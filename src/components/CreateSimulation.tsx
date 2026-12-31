import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createSimulation, StorageFullError } from '../lib/simulationService';
import { AI_PROVIDER, AI_MODEL } from '../config/aiProviders';
import { useLanguage } from '../contexts/LanguageContext';
import { findBlockingProblem, parseSimulationText } from '../lib/simulationFile';

interface CreateSimulationProps {
  isOpen: boolean;
  onClose: () => void;
  onJSONExtracted?: (json: any, userPrompt: string | null) => void;
  existingJSON?: any;
  /** Facts about the parent sim's start, for the remix LLM (`buildRemixNotes`).
   *  Sent as `app_notes`; a backend that predates it ignores the field. */
  remixNotes?: readonly string[];
  compact?: boolean;
  /** Opens the dialog on its import side: a file or pasted text, no AI. */
  startWithImport?: boolean;
  // Notifies the parent when streaming starts/stops so the parent can lock
  // close-on-click-outside (or any other dismissal path) until the run ends.
  onStreamingChange?: (streaming: boolean) => void;
}

// Default progress denominator for the /generate pipeline (skeleton + objects
// + 3 parallel detail stages = 6). The /remix pipeline emits a `plan` event
// with its own dynamic stage count, which overrides this default.
// Keep in sync with `modal_functions/sim_pipeline/__init__.py:_build_stages`.
const GENERATE_TOTAL_STAGES = 6;

function CreateSimulation({
  isOpen,
  onClose,
  onJSONExtracted,
  existingJSON,
  remixNotes,
  compact = false,
  startWithImport = false,
  onStreamingChange,
}: CreateSimulationProps) {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [extractedJSON, setExtractedJSON] = useState<any>(null);
  const [progress, setProgress] = useState(0);
  const [stageLabel, setStageLabel] = useState<string>('');
  const [showJSONInput, setShowJSONInput] = useState(startWithImport);
  const [jsonInput, setJsonInput] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const simulationAiUrl = (import.meta as any).env.VITE_SIMULATION_AI_URL;
  const simulationRemixUrl = (import.meta as any).env.VITE_SIMULATION_REMIX_URL;

  // Reset state when modal closes; open it on the side that was asked for
  useEffect(() => {
    if (!isOpen) {
      setInput('');
      setExtractedJSON(null);
      setProgress(0);
      setStageLabel('');
      setShowJSONInput(false);
      setJsonInput('');
      setJsonError(null);
    } else {
      setShowJSONInput(startWithImport);
    }
  }, [isOpen, startWithImport]);

  // Surface streaming state to the parent so it can disable dismissal paths
  // (click-outside, close button) while a generation/remix is in flight.
  useEffect(() => {
    if (onStreamingChange) onStreamingChange(isStreaming);
  }, [isStreaming, onStreamingChange]);

  // Extract JSON from text. Models sometimes wrap the config in prose or
  // markdown code fences, so we strip fences first, then scan for the first
  // balanced `{...}` block that parses into an object with `title` + `objects`.
  const extractJSON = (text: string): any | null => {
    const fenceStripped = text.replace(/```(?:json)?\s*([\s\S]*?)```/gi, '$1');
    const candidates: string[] = [];

    for (let i = 0; i < fenceStripped.length; i++) {
      if (fenceStripped[i] !== '{') continue;
      let depth = 0;
      let inString = false;
      let escape = false;
      for (let j = i; j < fenceStripped.length; j++) {
        const ch = fenceStripped[j];
        if (escape) { escape = false; continue; }
        if (ch === '\\') { escape = true; continue; }
        if (ch === '"') { inString = !inString; continue; }
        if (inString) continue;
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) {
            candidates.push(fenceStripped.slice(i, j + 1));
            break;
          }
        }
      }
    }

    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && parsed.title && parsed.objects) return parsed;
      } catch {
        // try next candidate
      }
    }
    return null;
  };

  // Handle creating from JSON paste
  // Import (M10): the pasted text, or the text of a chosen file.
  const importText = async (text: string) => {
    if (!text.trim()) {
      setJsonError(t('import.emptyFile'));
      return;
    }

    setJsonError(null);
    try {
      const parsed: any = parseSimulationText(text);

      // Validate it has required fields for a simulation
      if (!parsed?.title || !parsed.objects) {
        setJsonError(t('create.jsonMissingFields'));
        return;
      }

      // Refuse what would be saved and then open as a blank page.
      const problem = findBlockingProblem(parsed);
      if (problem) {
        setJsonError(t('import.wouldNotOpen', { problem }));
        return;
      }

      // Not from AI, and no parent: the original is in another browser. The
      // file carries no prompt, so user_prompt is null.
      const simulationId = await createSimulation(parsed, false, null, null);

      // `onJSONExtracted` is not called here: this path has already saved the
      // simulation, and every caller's handler saves what it is given, which
      // made two saved simulations out of one paste.
      onClose();
      navigate(`/simulation/${simulationId}`);
    } catch (error) {
      if (error instanceof StorageFullError) {
        setJsonError(t('storage.full'));
        return;
      }
      setJsonError(t('create.invalidJson', { message: error instanceof Error ? error.message : t('create.unknownError') }));
    }
  };

  const handleCreateFromJSON = () => importText(jsonInput);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again after a fix
    if (!file) return;
    try {
      await importText(await file.text());
    } catch (error) {
      console.error('Failed to read the file:', error);
      setJsonError(t('import.unreadable'));
    }
  };

  // Stream-and-parse one SSE pipeline run. Handles the shared `progress`/
  // `content`/`done`/`error` events plus the remix-only `plan` and `fallback`
  // events. The caller picks the URL, payload, and starting denominator so the
  // same helper drives both /generate and /remix.
  const runSseStream = async (
    url: string,
    body: any,
    initialTotalStages: number
  ): Promise<{ assembledContent: string; fallbackReason: string | null; streamError: string | null }> => {
    let totalStages = initialTotalStages;
    let completedCount = 0;
    let assembledContent = '';
    let streamError: string | null = null;
    let fallbackReason: string | null = null;
    const inFlight = new Map<string, string>();
    // Local progress mirror so we can ratchet — `setProgress(prev => …)` would
    // also work, but keeping a local copy avoids any state-batching surprises.
    let progressShown = 0;
    const advanceProgress = (next: number) => {
      const ratcheted = Math.max(progressShown, Math.min(95, next));
      if (ratcheted !== progressShown) {
        progressShown = ratcheted;
        setProgress(ratcheted);
      }
    };

    setProgress(0);
    setStageLabel(t('create.connecting'));

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    if (!response.body) {
      throw new Error('Response has no body — streaming not supported by this transport.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    // Read the SSE stream. Events are delimited by `\n\n`; each event is a
    // sequence of lines, only the `data: ...` lines carry the JSON payload.
     
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sepIdx;
      while ((sepIdx = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, sepIdx);
        buffer = buffer.slice(sepIdx + 2);
        for (const line of block.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const dataStr = line.slice(6);
          let event: any;
          try {
            event = JSON.parse(dataStr);
          } catch {
            console.warn('Failed to parse SSE event:', dataStr);
            continue;
          }

          if (event.type === 'progress') {
            const { stage, status, label } = event;
            const display: string = label || stage;
            if (status === 'started') {
              inFlight.set(stage, display);
              setStageLabel(display);
            } else if (status === 'done') {
              inFlight.delete(stage);
              completedCount += 1;
              // Cap at 95% until we receive the final content + done so the
              // bar doesn't sit at 100% while we're still parsing.
              advanceProgress((completedCount / Math.max(totalStages, 1)) * 100);
              const stillRunning = Array.from(inFlight.values());
              setStageLabel(stillRunning.length > 0
                ? stillRunning[stillRunning.length - 1]
                : t('create.finalizing'));
            }
          } else if (event.type === 'plan') {
            // Remix router has chosen the fills; size the progress bar to match
            // the actual stage count and re-evaluate immediately so the bar
            // doesn't sit at the conservative initial denominator.
            const t = typeof event.total_stages === 'number' ? event.total_stages : null;
            if (t && t > 0) {
              totalStages = t;
              advanceProgress((completedCount / Math.max(totalStages, 1)) * 100);
            }
          } else if (event.type === 'fallback') {
            fallbackReason = (event.reason as string) || 'Falling back to full generation';
          } else if (event.type === 'content') {
            assembledContent += event.content || '';
          } else if (event.type === 'done') {
            progressShown = 100;
            setProgress(100);
            setStageLabel(t('create.done'));
          } else if (event.type === 'error') {
            streamError = event.error || 'Unknown error';
          }
        }
      }
    }

    return { assembledContent, fallbackReason, streamError };
  };

  // Handle generating simulation with AI. For new sims, posts to the /generate
  // endpoint. For remixes (existingJSON set), posts to the /remix endpoint;
  // the router stage there picks a minimal subset of fills to re-run, and on
  // skeleton-level edits emits a `fallback` event prompting us to re-call
  // /generate with the legacy "edit this simulation" message format.
  const handleGenerate = async () => {
    if (!input.trim() || isStreaming) return;

    const userInput = input.trim();
    const isRemix = !!existingJSON;

    if (isRemix && !simulationRemixUrl) {
      alert(t('create.remixNotConfigured'));
      return;
    }

    setInput('');
    setIsStreaming(true);

    try {
      let assembledContent = '';
      let streamError: string | null = null;

      if (isRemix) {
        // First attempt: the selective /remix endpoint. Start with a denominator
        // that assumes the worst case (router + all 4 fills); the `plan` event
        // narrows it once we know which fills are actually running. This keeps
        // the bar from snapping to 95% on the router-done event when only a
        // subset of fills will follow.
        const remixResult = await runSseStream(
          simulationRemixUrl,
          {
            messages: [{ role: 'user', content: userInput }],
            parent_json: existingJSON,
            app_notes: remixNotes ?? [],
            provider: AI_PROVIDER,
            model: AI_MODEL,
          },
          5
        );

        if (remixResult.streamError) {
          streamError = remixResult.streamError;
        } else if (remixResult.fallbackReason) {
          // Router determined the edit needs full regeneration. Re-call /generate
          // with the legacy two-message payload so the full pipeline runs.
          console.info('Remix fell back to full generate:', remixResult.fallbackReason);
          setStageLabel(t('create.regeneratingFromScratch'));
          const generateResult = await runSseStream(
            simulationAiUrl,
            {
              messages: [
                {
                  role: 'user',
                  content: `I want to edit this simulation. Current JSON: ${JSON.stringify(existingJSON, null, 2)}`,
                },
                { role: 'user', content: userInput },
              ],
              provider: AI_PROVIDER,
              model: AI_MODEL,
            },
            GENERATE_TOTAL_STAGES
          );
          assembledContent = generateResult.assembledContent;
          streamError = generateResult.streamError;
        } else {
          assembledContent = remixResult.assembledContent;
        }
      } else {
        const generateResult = await runSseStream(
          simulationAiUrl,
          {
            messages: [{ role: 'user', content: userInput }],
            provider: AI_PROVIDER,
            model: AI_MODEL,
          },
          GENERATE_TOTAL_STAGES
        );
        assembledContent = generateResult.assembledContent;
        streamError = generateResult.streamError;
      }

      if (streamError) {
        console.error('Pipeline error:', streamError);
        setInput(userInput); // keep the request, so it can be sent again
        alert(t(isRemix ? 'create.aiNoAnswerRemix' : 'create.aiNoAnswer')); // the cause is in the console
        return;
      }

      const json = extractJSON(assembledContent);
      if (json) {
        // Detect the soft no-op case in remix mode: the router decided no
        // fills were needed, so the backend echoed the parent unchanged.
        if (isRemix && existingJSON && JSON.stringify(json) === JSON.stringify(existingJSON)) {
          setInput(userInput); // keep the request, so it can be reworded
          alert(t('create.noChangesNeeded'));
          return;
        }
        setExtractedJSON(json);
        if (onJSONExtracted) {
          onJSONExtracted(json, userInput);
        }
      } else {
        console.warn('AI stream finished but no valid simulation JSON was found. Raw content:', assembledContent);
        setInput(userInput); // keep the request, so it can be sent again
        alert(t(isRemix ? 'create.noJsonFoundRemix' : 'create.noJsonFound'));
      }
    } catch (error) {
      console.error('Error calling chat API:', error);
      setInput(userInput); // keep the request, so it can be sent again
      alert(t(isRemix ? 'create.aiNoAnswerRemix' : 'create.aiNoAnswer'));
    } finally {
      setProgress(100);
      // Small delay to show 100% before hiding
      setTimeout(() => {
        setIsStreaming(false);
      }, 300);
    }
  };

  // Handle Enter key
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleGenerate();
    }
  };

  // Early return checks after all hooks are called
  if (!simulationAiUrl) {
    console.error('Missing env.VITE_SIMULATION_AI_URL');
    return null;
  }

  // For compact mode, don't show modal wrapper - just return content
  // For non-compact mode, early return if not open
  if (!compact && !isOpen) return null;

  if (compact) {
    // Compact version for popup
    return (
      <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-4 mx-auto min-w-[400px] max-w-[500px]">
        {extractedJSON && (
          <div className="mb-3 p-2 bg-green-50 border border-green-200 rounded text-sm text-green-800">
            {t('create.jsonDetected')}
          </div>
        )}
        {isStreaming && (
          <div className="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-blue-800">{t('create.generating')}</span>
              <span className="text-xs text-blue-600">{Math.round(progress)}%</span>
            </div>
            <div className="w-full bg-blue-200 rounded-full h-2 overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-300 ease-out"
                style={{ width: `${progress}%` }}
              >
                <div className="h-full w-full bg-gradient-to-r from-blue-400 via-blue-500 to-blue-600 animate-pulse"></div>
              </div>
            </div>
            {stageLabel && (
              <div className="mt-2 text-xs text-blue-700">{stageLabel}</div>
            )}
          </div>
        )}
        <div className="mb-3">
          {showJSONInput && (
            <div className="mt-2">
              <textarea
                value={jsonInput}
                onChange={(e) => {
                  setJsonInput(e.target.value);
                  setJsonError(null);
                }}
                placeholder={t('create.jsonPlaceholder')}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm font-mono"
                rows={8}
              />
              {jsonError && (
                <div className="mt-2 text-sm text-red-600">{jsonError}</div>
              )}
              <button
                onClick={handleCreateFromJSON}
                disabled={!jsonInput.trim()}
                className="mt-2 px-4 py-2 bg-primary text-white rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
              >
                {t('create.createSimulation')}
              </button>
            </div>
          )}
        </div>
        {!showJSONInput && (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={existingJSON ? t('create.placeholderEdits') : t('create.placeholderSimulation')}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                rows={3}
                disabled={isStreaming}
              />
              <button
                onClick={handleGenerate}
                disabled={!input.trim() || isStreaming}
                className="px-4 py-2 bg-primary text-white rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
              >
                {t('create.generate')}
              </button>
            </div>
            <p className="text-left text-xs text-gray-500 leading-snug" data-testid="create-beta-hint">
              {t('beta.createHint')}
            </p>
          </div>
        )}
      </div>
    );
  }

  // Full version for modal/page
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black bg-opacity-50" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-4xl" style={showJSONInput ? undefined : { height: 'calc(90vh - 100px)' }}>
        <div className="bg-primary text-white px-6 py-4 flex justify-between items-center rounded-t-xl">
          <div>
            <h2 className="text-2xl font-semibold">{t(showJSONInput ? 'import.title' : 'create.modalTitle')}</h2>
            <p className="text-sm opacity-90">{t(showJSONInput ? 'import.subtitle' : 'create.modalSubtitle')}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setJsonError(null);
                setShowJSONInput(!showJSONInput);
              }}
              className="text-sm text-white hover:text-gray-200 underline"
            >
              {showJSONInput ? t('create.toggleUseAi') : t('create.toggleUseJson')}
            </button>
            <button
              onClick={onClose}
              className="text-white hover:text-gray-200 text-2xl leading-none"
            >
              ×
            </button>
          </div>
        </div>
        <div className="h-[calc(100%-80px)] flex flex-col">
          {/* Content Area */}
          <div className={showJSONInput ? 'hidden' : 'flex-1 overflow-y-auto p-6'}>
            {!existingJSON && (
              <div className="text-center text-gray-500 mt-12">
                <h2 className="text-xl font-semibold mb-2">{t('create.emptyHeading')}</h2>
                <p className="text-gray-600">
                  {t('create.emptyBody')}
                </p>
                <div className="mt-6 text-left max-w-md mx-auto bg-gray-50 p-4 rounded-lg">
                  <p className="font-semibold mb-2">{t('create.examplePromptsLabel')}</p>
                  <ul className="text-sm space-y-1 text-gray-700">
                    <li>• {t('create.example1')}</li>
                    <li>• {t('create.example2')}</li>
                    <li>• {t('create.example3')}</li>
                  </ul>
                </div>
              </div>
            )}
            {isStreaming && (
              <div className="text-center mt-8 max-w-md mx-auto">
                <div className="bg-blue-50 border border-blue-200 rounded-lg px-6 py-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-base font-medium text-blue-800">{t('create.generating')}</span>
                    <span className="text-sm text-blue-600">{Math.round(progress)}%</span>
                  </div>
                  <div className="w-full bg-blue-200 rounded-full h-3 overflow-hidden shadow-inner">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all duration-300 ease-out relative"
                      style={{ width: `${progress}%` }}
                    >
                      <div className="h-full w-full bg-gradient-to-r from-blue-400 via-blue-500 to-blue-600 animate-pulse"></div>
                    </div>
                  </div>
                  {stageLabel && (
                    <div className="mt-3 text-sm text-blue-700">{stageLabel}</div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons (when JSON is detected) */}
          {extractedJSON && (
            <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
              <div className="text-sm text-green-700 mb-2">{t('create.jsonDetected')}</div>
            </div>
          )}

          {/* Input Area */}
          <div className="px-6 py-4 border-t border-gray-200">
            {showJSONInput ? (
              <div data-testid="import-form">
                <label className="inline-block cursor-pointer rounded-lg bg-primary px-6 py-3 font-medium text-white hover:opacity-90 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2">
                  {t('import.chooseFile')}
                  <input
                    type="file"
                    accept=".json,.txt,application/json,text/plain"
                    onChange={handleImportFile}
                    className="sr-only"
                    data-testid="import-file"
                  />
                </label>
                <p className="mb-2 mt-5 text-sm text-gray-600">{t('import.orPaste')}</p>
                <textarea
                  value={jsonInput}
                  onChange={(e) => {
                    setJsonInput(e.target.value);
                    setJsonError(null);
                  }}
                  placeholder={t('create.jsonPlaceholder')}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-mono text-sm"
                  rows={8}
                />
                {jsonError && (
                  <div className="mt-2 text-sm text-red-600" role="alert" data-testid="import-error">{jsonError}</div>
                )}
                <button
                  onClick={handleCreateFromJSON}
                  disabled={!jsonInput.trim()}
                  className="mt-3 px-6 py-3 bg-primary text-white rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                >
                  {t('import.importText')}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex gap-3">
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder={existingJSON ? t('create.placeholderEdits') : t('create.placeholderSimulation')}
                    className="flex-1 px-4 py-3 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                    rows={3}
                    disabled={isStreaming}
                  />
                  <button
                    onClick={handleGenerate}
                    disabled={!input.trim() || isStreaming}
                    className="px-6 py-3 bg-primary text-white rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                  >
                    {t('create.generate')}
                  </button>
                </div>
                <p className="text-xs text-gray-500 leading-snug" data-testid="create-beta-hint">
                  {t('beta.createHint')}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default CreateSimulation;
