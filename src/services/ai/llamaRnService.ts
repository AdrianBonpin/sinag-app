/**
 * llama.rn Inference Service (iOS < 26 Fallback)
 *
 * Wraps llama.rn for on-device inference with GGUF models.
 * Supports two models: Qwen3.5 0.8B (default) and Gemma 4 E2B (optional upgrade).
 * Uses ChatML prompt format compatible with the Aliw system prompt.
 *
 * Resource optimization: dynamically scales n_ctx and n_gpu_layers
 * based on device memory, reducing context for smaller devices.
 */

import { Platform } from 'react-native';
import { initLlama, loadLlamaModelInfo } from 'llama.rn';
import * as FileSystem from 'expo-file-system/legacy';
import type { AIMessage } from './types';
import { formatChatML } from './prompts';
import {
  LLAMA_RN_DEFAULT_DISPLAY_NAME,
  LLAMA_RN_GEMMA_DISPLAY_NAME,
} from './constants';
import { getToolDefinitions, executeToolCall } from './tools';
import type { ToolDefinition } from './tools';
import { registerAllTools } from './tools/handlers';

// ── Types ─────────────────────────────────────────────────────

export type LlamaRnModel = 'qwen3.5-0.8b' | 'gemma-4-e2b';

interface LlamaContext {
  completion: (params: any, onToken?: (data: any) => void) => Promise<{ text: string; timings: any }>;
}

// ── Inference Timeout and Output Length ──────────────────────

/** Inference timeout: 45s for on-device (added margin for larger n_predict) */
const INFERENCE_TIMEOUT_MS = 45_000;

/**
 * Default output length for Bible study responses.
 * Per Qwen3.5 best practices, the recommended output is 32,768 tokens.
 * On-device we use 2048 — long enough for thorough Bible explanations
 * but short enough to keep inference time reasonable on mobile.
 */
const DEFAULT_N_PREDICT = 2_048;

/**
 * Minimum output length for constrained devices.
 * Still enough for 1-3 sentence responses + verse citations.
 */
const MIN_N_PREDICT = 1_024;

// ── Dynamic Context Sizing ────────────────────────────────────

interface DeviceMemoryInfo {
  totalMemoryMB: number;
  freeMemoryMB: number;
}

let _cachedMemoryInfo: DeviceMemoryInfo | null = null;

/** Accumulates tool calls from streaming TokenData callbacks */
let _collectedToolCalls: Array<{
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}> = [];

/**
 * Estimate device memory in MB. Uses platform-specific APIs.
 * Falls back to conservative estimates when APIs are unavailable.
 */
async function getDeviceMemory(): Promise<DeviceMemoryInfo> {
  if (_cachedMemoryInfo) return _cachedMemoryInfo;

  if (Platform.OS === 'ios') {
    try {
      const memInfo = (globalThis as any).performance?.memory;
      if (memInfo) {
        _cachedMemoryInfo = {
          totalMemoryMB: memInfo.jsHeapSizeLimit / (1024 * 1024),
          freeMemoryMB: (memInfo.jsHeapSizeLimit - memInfo.totalJSHeapSize) / (1024 * 1024),
        };
        return _cachedMemoryInfo;
      }
    } catch { /* fall through */ }
    
    try {
      const freeSpace = await FileSystem.getFreeDiskStorageAsync();
      const freeGB = freeSpace / (1024 * 1024 * 1024);
      if (freeGB > 50) {
        _cachedMemoryInfo = { totalMemoryMB: 6_144, freeMemoryMB: 2_048 };
      } else if (freeGB > 20) {
        _cachedMemoryInfo = { totalMemoryMB: 4_096, freeMemoryMB: 1_024 };
      } else {
        _cachedMemoryInfo = { totalMemoryMB: 2_048, freeMemoryMB: 512 };
      }
      return _cachedMemoryInfo;
    } catch {
      _cachedMemoryInfo = { totalMemoryMB: 2_048, freeMemoryMB: 512 };
      return _cachedMemoryInfo;
    }
  }
  
  _cachedMemoryInfo = { totalMemoryMB: 4_096, freeMemoryMB: 1_024 };
  return _cachedMemoryInfo;
}

/**
 * Memory pressure thresholds for inference safety.
 * Based on empirical testing with Qwen3.5-0.8B Q4_K_M (~500MB model).
 */
const MEMORY_PRESSURE_WARN_MB = 200;
const MEMORY_PRESSURE_CRITICAL_MB = 100;

/**
 * Check memory pressure and adjust n_predict accordingly.
 * Called before each inference call to prevent OOM crashes.
 *
 * @returns Adjusted n_predict value
 */
async function adjustNpredictForMemory(
  baseNPredict: number,
): Promise<{ nPredict: number; isConstrained: boolean }> {
  const memInfo = await getDeviceMemory();

  if (memInfo.freeMemoryMB < MEMORY_PRESSURE_CRITICAL_MB) {
    // Critical: minimum tokens, warn user
    return {
      nPredict: MIN_N_PREDICT,
      isConstrained: true,
    };
  }

  if (memInfo.freeMemoryMB < MEMORY_PRESSURE_WARN_MB) {
    // Warning: reduce output length
    return {
      nPredict: Math.min(baseNPredict, MIN_N_PREDICT),
      isConstrained: true,
    };
  }

  return { nPredict: baseNPredict, isConstrained: false };
}

/**
 * Determine optimal n_ctx (context window) based on device memory.
 *
 * Qwen3.5 natively supports 262,144 context, but on-device we must
 * balance memory usage. Larger contexts improve multi-turn conversation
 * quality by preserving more history.
 *
 * Values chosen empirically for llama.cpp on mobile:
 *   - 4096: fits comfortably on Pro devices, allows ~8-10 message turns
 *   - 2048: standard for mid-range devices, ~4-5 message turns
 *   - 1024: constrained mode, 2-3 turns
 */
function chooseContextSize(memoryInfo: DeviceMemoryInfo): number {
  if (memoryInfo.totalMemoryMB >= 6_000) return 4_096;  // High-end: full conversations with history
  if (memoryInfo.totalMemoryMB >= 3_000) return 2_048;  // Mid-range: enough for most interactions
  return 1_024; // Constrained: brief Q&A only
}

function chooseGpuLayers(memoryInfo: DeviceMemoryInfo): number {
  // GPU layers consume significant VRAM — CPU-only is safer on most devices
  if (memoryInfo.totalMemoryMB >= 6_000 && memoryInfo.freeMemoryMB > 2_000) return 1;
  return 0;
}

// ── State ─────────────────────────────────────────────────────

let activeContext: LlamaContext | null = null;
let activeModelId: LlamaRnModel | null = null;

// ── Model Path ─────────────────────────────────────────────────

export function getLlamaRnModelPath(modelId: LlamaRnModel): string {
  const docsDir = FileSystem.documentDirectory || '';
  const base = docsDir.endsWith('/') ? docsDir.slice(0, -1) : docsDir;
  return `${base}/llama-rn-models/${modelId}/${modelId}.gguf`;
}

// ── Model Info ─────────────────────────────────────────────────

export async function getLlamaRnModelInfo(modelPath: string): Promise<any> {
  try {
    return await loadLlamaModelInfo(`file://${modelPath}`);
  } catch {
    return null;
  }
}

export async function isLlamaRnModelReady(modelId: LlamaRnModel): Promise<boolean> {
  const path = getLlamaRnModelPath(modelId);
  const fileInfo = await FileSystem.getInfoAsync(path);
  return fileInfo.exists && (fileInfo.size ?? 0) > 0;
}

// ── Model Lifecycle ────────────────────────────────────────────

export async function loadLlamaRnModel(modelId: LlamaRnModel): Promise<void> {
  const path = getLlamaRnModelPath(modelId);
  const ready = await isLlamaRnModelReady(modelId);
  if (!ready) {
    throw new Error(`Model ${modelId} not downloaded. Download it in Settings first.`);
  }

  const memInfo = await getDeviceMemory();
  const nCtx = chooseContextSize(memInfo);
  const nGpuLayers = chooseGpuLayers(memInfo);

  // Try two configs: GPU-accelerated first, CPU fallback (conservative for memory)
  const configs = [
    {
      label: 'GPU',
      model: path,
      n_ctx: nCtx,
      n_gpu_layers: nGpuLayers > 0 ? nGpuLayers : 1,
      n_batch: 256,
    },
    {
      label: 'CPU',
      model: path,
      n_ctx: nCtx,
      n_gpu_layers: 0,
      n_batch: 128,
    },
  ];

  let lastError: Error | null = null;

  for (const config of configs) {
    try {
      const context = await initLlama(config as any);
      activeContext = context;
      activeModelId = modelId;
      return;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      lastError = new Error(`Failed to load model (${config.label}): ${message}`);
    }
  }

  throw lastError ?? new Error('Failed to load model: unknown error');
}

export async function unloadLlamaRnModel(): Promise<void> {
  activeContext = null;
  activeModelId = null;
  // llama.rn context is garbage-collected when reference is lost
}

export function getActiveLlamaRnModel(): LlamaRnModel | null {
  return activeModelId;
}

// ── Inference ──────────────────────────────────────────────────

/**
 * Stop words: terminate generation when these tokens appear.
 * Includes Qwen thinking tags to prevent thinking from leaking through.
 */
const LLAMA_STOP_WORDS = [
  '</s>', '<|end|>', '<|eot_id|>', '<|end_of_text|>',
  '<|im_end|>', '<|end_of_turn|>', '<|endoftext|>',
];

/**
 * Safety-net thinking tag stripper.
 *
 * Primary thinking control is at the template level via
 * chat_template_kwargs.enable_thinking = 'false'. This function
 * handles edge cases where the model still emits thinking tokens
 * despite template control (rare with 0.8B in non-thinking mode).
 *
 * Handles:
 *   - Structured tags: <think>...</think>, <response>...</response>
 *   - Fullwidth variants: 〈think〉...〈/think〉
 *   - Freeform preambles: "Thinking Process:" headers
 */
function stripThinkingTags(text: string): string {
  let cleaned = text
    // Fullwidth think/talk close tags
    .replace(/〈\/?\s*(think|talk)\s*〉/gi, '')
    // Regular angle bracket think/response/talk
    .replace(/<\/?\s*(think|response|talk)\s*>/gi, '')
    // Malformed double-close
    .replace(/<\s*>\s*/g, '');

  // Strip "Thinking Process:" preamble if present at the start.
  // Only strip if it appears within the first 3 non-empty lines.
  const lines = cleaned.split('\n');
  const nonEmptyLines: { idx: number; text: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.length > 0) nonEmptyLines.push({ idx: i, text: trimmed });
  }

  // Check first 3 non-empty lines for thinking preamble
  let cutIdx = 0;
  for (let i = 0; i < Math.min(nonEmptyLines.length, 3); i++) {
    const line = nonEmptyLines[i].text;
    if (
      /^Thinking Process\s*:/im.test(line) ||
      /^\d+\.\s*Analyze\s+(the\s+)?(Request|User|Message)/im.test(line) ||
      /^\*\s{1,4}(Role|Language|Formatting|Instruction)\s*:/im.test(line)
    ) {
      cutIdx = nonEmptyLines[i].idx + 1;
    } else if (line.length > 20) {
      // Hit substantial content — stop scanning
      break;
    }
  }

  if (cutIdx > 0 && cutIdx < lines.length) {
    cleaned = lines.slice(cutIdx).join('\n').trim();
  }

  return cleaned.trim();
}

/**
 * Strip any remaining tool call XML blocks from streaming text.
 * Safety net only — native tool calling (Phase 3) prevents these.
 */
function stripToolCallBlocks(text: string): string {
  return text
    .replace(/<tool_call[\s\S]*?<\/tool_call>/gi, '')
    .replace(/\[TOOL_CALL name="[^"]+"\].*?\[\/TOOL_CALL\]/gs, '')
    .trim();
}

/**
 * Build OpenAI-compatible messages array for llama.rn's `messages` param.
 * The system prompt is prepended as the first message. Assistant messages
 * from chatStore are already culled of thinking content by getMessagesForAI().
 */
function buildOAICompatibleMessages(
  messages: AIMessage[],
  systemPrompt: string,
): Array<{ role: string; content: string }> {
  const result: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt },
  ];

  for (const msg of messages) {
    if (msg.role === 'user' || msg.role === 'assistant') {
      result.push({ role: msg.role, content: msg.content });
    }
  }

  return result;
}

/**
 * Convert our ToolDefinition format to llama.rn's OpenAI-compatible
 * tools array. Each tool gets `type: 'function'` wrapper with JSON
 * Schema parameters.
 */
function buildNativeTools(
  toolDefs: ToolDefinition[],
): Array<{
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, unknown>;
      required: string[];
    };
  };
}> {
  return toolDefs.map((def) => ({
    type: 'function' as const,
    function: {
      name: def.name,
      description: def.description,
      parameters: {
        type: 'object' as const,
        properties: def.parameters.properties as Record<string, unknown>,
        required: def.parameters.required,
      },
    },
  }));
}

export async function streamLlamaRnInference(
  messages: AIMessage[],
  systemPrompt: string,
  onChunk: (accumulatedText: string) => void,
): Promise<string> {
  if (!activeContext) {
    throw new Error('Model not loaded. Load a model in Settings first.');
  }

  let fullText = '';
  let timedOut = false;

  // Timeout to prevent hanging inference
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => {
      timedOut = true;
      reject(new Error('Inference timed out. The model took too long to respond.'));
    }, INFERENCE_TIMEOUT_MS),
  );

  // Get tool definitions for native tool calling.
  // Tools are passed via the `tools` completion param (llama.rn uses
  // the Jinja template to format them in the model's native syntax).
  // No tools are injected into the system prompt — this frees ~150 tokens.
  const allowNetwork = false;
  const toolDefs = getToolDefinitions(allowNetwork);
  const nativeTools = toolDefs.length > 0 ? buildNativeTools(toolDefs) : undefined;

  registerAllTools();

  const memInfo = await getDeviceMemory();
  const baseNPredict = memInfo.totalMemoryMB >= 4_000 ? DEFAULT_N_PREDICT : MIN_N_PREDICT;
  const { nPredict, isConstrained } = await adjustNpredictForMemory(baseNPredict);

  if (isConstrained) {
    console.warn('[llama.rn] Memory constrained — using reduced n_predict:', nPredict);
  }

  // Build OpenAI-compatible messages for llama.rn's chat template.
  // The template handles ChatML formatting and thinking mode control.
  // chat_template_kwargs.enable_thinking = 'false' tells the Qwen3.5
  // template to output non-thinking markers (<output>) instead of
  // reasoning markers.
  const oaiMessages = buildOAICompatibleMessages(messages, systemPrompt);

  const completionPromise = activeContext.completion(
    {
      messages: oaiMessages,
      n_predict: nPredict,
      temperature: 1.0,
      top_p: 1.0,
      top_k: 20,
      min_p: 0.0,
      presence_penalty: 2.0,
      repetition_penalty: 1.0,
      stop: LLAMA_STOP_WORDS,
      chat_template_kwargs: { enable_thinking: 'false' },
      add_generation_prompt: true,
      tools: nativeTools,
      tool_choice: nativeTools ? 'auto' : undefined,
    },
    (data: any) => {
      if (timedOut) return;
      const token = data?.token || '';
      if (token) {
        fullText += token;
      }
      // Collect any tool calls emitted during streaming
      if (data?.tool_calls) {
        for (const tc of data.tool_calls) {
          _collectedToolCalls.push({
            id: tc.id || `call_${Date.now()}`,
            name: tc.function?.name || tc.name || 'unknown',
            arguments: typeof tc.function?.arguments === 'string'
              ? JSON.parse(tc.function.arguments)
              : (tc.arguments || {}),
          });
        }
      }
      onChunk(stripToolCallBlocks(stripThinkingTags(fullText)));
    },
  );

  // Race between completion and timeout
  const completionResult = await Promise.race([completionPromise, timeoutPromise]);

  // Ensure non-empty response
  if (!fullText || fullText.trim().length === 0) {
    throw new Error('The model produced an empty response. Please try again.');
  }

  // ── Post-processing: Execute native tool calls ────────────
  // llama.rn returns parsed tool_calls directly in the completion
  // result via the TokenData callback. Extract tool calls from the
  // final accumulated state and from any callbacks that fired.
  //
  // Tool calls collected during streaming are executed after the
  // primary completion finishes. Results are fed back into a
  // continuation completion for up to 3 rounds.
  const maxRounds = 3;
  let currentText = fullText;
  let pendingToolCalls: Array<{
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  }> = _collectedToolCalls.length > 0 ? [..._collectedToolCalls] : [];

  for (let round = 0; round < maxRounds; round++) {
    if (pendingToolCalls.length === 0) break;

    // Execute all tool calls from this round
    const results: string[] = [];
    for (const tc of pendingToolCalls) {
      try {
        const result = await executeToolCall({
          id: tc.id || `call_${Date.now()}_${round}`,
          name: tc.name,
          arguments: tc.arguments,
        });
        results.push(`[Tool result for ${tc.name}]: ${result.content}`);
      } catch (e: any) {
        results.push(`[Tool result for ${tc.name}]: Error - ${e.message}`);
      }
    }

    // Reset collected tool calls for the next round
    _collectedToolCalls = [];

    const continuationPrompt = `Here are the results of your tool calls. Use this information to answer the user:\n\n${results.join('\n')}`;

    // Build continuation messages: keep full history + add tool results
    const contMessages: AIMessage[] = [
      ...messages,
      { role: 'assistant' as const, content: currentText },
      { role: 'user' as const, content: continuationPrompt },
    ];

    const contOaiMessages = buildOAICompatibleMessages(contMessages, systemPrompt);

    fullText = '';
    const contPromise = activeContext.completion(
      {
        messages: contOaiMessages,
        n_predict: nPredict,
        temperature: 1.0,
        top_p: 1.0,
        stop: LLAMA_STOP_WORDS,
        chat_template_kwargs: { enable_thinking: 'false' },
        add_generation_prompt: true,
        tools: nativeTools,
        tool_choice: 'auto',
      },
      (data: any) => {
        if (timedOut) return;
        const token = data?.token || '';
        if (token) {
          fullText += token;
          // Collect any tool calls from streaming callbacks
          if (data?.tool_calls) {
            for (const tc of data.tool_calls) {
              _collectedToolCalls.push({
                id: tc.id || `call_${Date.now()}_${round}`,
                name: tc.function?.name || tc.name || 'unknown',
                arguments: typeof tc.function?.arguments === 'string'
                  ? JSON.parse(tc.function.arguments)
                  : (tc.arguments || {}),
              });
            }
          }
          onChunk(stripToolCallBlocks(stripThinkingTags(fullText)));
        }
      },
    );

    await Promise.race([contPromise, timeoutPromise]);

    currentText = fullText;
    pendingToolCalls = [..._collectedToolCalls];
    _collectedToolCalls = [];

    if (pendingToolCalls.length === 0) break;
  }

  return stripThinkingTags(currentText || fullText);
}

// ── Unload Timer ───────────────────────────────────────────────

let unloadTimer: ReturnType<typeof setTimeout> | null = null;

export function startLlamaRnUnloadTimer(minutes: number = 2): void {
  clearLlamaRnUnloadTimer();
  unloadTimer = setTimeout(() => {
    unloadLlamaRnModel().catch(() => {});
    unloadTimer = null;
  }, minutes * 60 * 1000);
}

export function clearLlamaRnUnloadTimer(): void {
  if (unloadTimer) {
    clearTimeout(unloadTimer);
    unloadTimer = null;
  }
}

// ── Display Helpers ────────────────────────────────────────────

export function getLlamaRnModelDisplayName(modelId: LlamaRnModel): string {
  switch (modelId) {
    case 'qwen3.5-0.8b':
      return LLAMA_RN_DEFAULT_DISPLAY_NAME;
    case 'gemma-4-e2b':
      return LLAMA_RN_GEMMA_DISPLAY_NAME;
    default:
      return modelId;
  }
}
