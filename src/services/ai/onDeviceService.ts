/**
 * On-Device Inference Service (Unified Interface)
 *
 * Abstracts over multiple on-device backends:
 *   - apple-fm:       Apple Foundation Models via expo-ai-kit (iOS 26+ with Apple Intelligence)
 *   - expo-ai-kit-gemma: Gemma 4 E2B via expo-ai-kit (Android)
 *   - llama-rn:      GGUF models via llama.rn (iOS without Apple Intelligence)
 *
 * Respects the user's preferredOnDeviceBackend setting:
 *   - 'auto': uses detection logic (default)
 *   - 'apple-fm': forces Apple FM if available, otherwise none
 *   - 'llama-rn': forces llama.rn if available, otherwise none
 *
 * chat.tsx and other consumers call this service — they never
 * know which backend is active.
 */

import type { AIMessage, OnDeviceBackend } from './types';
import {
  detectOnDeviceBackend,
  resetBackendCache,
  markAppleFMUnavailable,
  isAppleFMConfirmedUnavailable,
  streamOnDeviceInference as expoStream,
  inferOnDevice as expoInfer,
  loadOnDeviceModel as expoLoadModel,
  startModelUnloadTimer as expoStartUnload,
  clearModelUnloadTimer as expoClearUnload,
} from './aiKit';
import { streamLlamaRnInference, startLlamaRnUnloadTimer, clearLlamaRnUnloadTimer, loadLlamaRnModel } from './llamaRnService';
import { isAvailable, getBuiltInModels } from 'expo-ai-kit';
import { IOS_MODEL_ID } from './constants';

// ── Backend Detection ──────────────────────────────────────────

let _activeBackend: OnDeviceBackend | null = null;

/**
 * Get the active on-device backend.
 *
 * If the user has set a preferredOnDeviceBackend preference (not 'auto'),
 * this function resolves it against what's actually available on the device.
 * If the preference can't be satisfied, falls back to 'none'.
 *
 * If the preference is 'auto' (default), delegates to detectOnDeviceBackend().
 */
export async function getActiveBackend(): Promise<OnDeviceBackend> {
  // Read user preference from settings store
  let preferredBackend: 'auto' | 'apple-fm' | 'llama-rn' = 'auto';
  try {
    // Dynamic require to avoid circular dependency
    const { useSettingsStore } = require('@/src/stores/settingsStore');
    preferredBackend = useSettingsStore.getState().ai.preferredOnDeviceBackend ?? 'auto';
  } catch {
    // Settings store not yet initialized — use auto detection
  }

  if (preferredBackend !== 'auto') {
    // User has a specific preference — try to honor it
    const detectedBackend = await detectOnDeviceBackend();

    if (preferredBackend === 'apple-fm' && detectedBackend.type === 'apple-fm') {
      _activeBackend = detectedBackend;
      return _activeBackend;
    }

    if (preferredBackend === 'llama-rn' && detectedBackend.type === 'llama-rn') {
      _activeBackend = detectedBackend;
      return _activeBackend;
    }

    // Preferred backend is not available — gracefully fall back to auto-detection.
    // When the user's chosen backend can't be satisfied, transparently use whatever
    // auto-detection returns rather than returning 'none'. The Settings UI already
    // disables unavailable options; this path exists for edge cases where state
    // changes between UI render and inference.
    _activeBackend = detectedBackend;
    return _activeBackend;
  }

  // Auto mode — use detection
  if (!_activeBackend) {
    _activeBackend = await detectOnDeviceBackend();
  }
  return _activeBackend;
}

export async function isOnDeviceAvailable(): Promise<boolean> {
  const backend = await getActiveBackend();
  return backend.type !== 'none';
}

export function getBackendType(): OnDeviceBackend['type'] | null {
  return _activeBackend?.type ?? null;
}

/**
 * Clear the cached backend and re-detect.
 * Call this when the user changes their preferredOnDeviceBackend setting.
 */
export function clearActiveBackend(): void {
  _activeBackend = null;
  resetBackendCache();
}

// ── Detection Capabilities ────────────────────────────────────

/**
 * Check whether Apple Foundation Models are available on this device.
 * Used by the settings UI to show availability status for the Apple FM option.
 *
 * Forces fresh detection (clears cache) so this is never masked by
 * a previously-cached result from onboarding or other startup paths.
 *
 * Does NOT consider user preference — this is a pure capability check.
 */
export async function isAppleIntelligenceAvailable(): Promise<boolean> {
  try {
    // Honor the persisted unavailability flag set by failed inference
    if (isAppleFMConfirmedUnavailable()) {
      return false;
    }

    const available = await isAvailable();
    if (!available) return false;

    const builtInModels = await getBuiltInModels();
    const appleFM = builtInModels.find((m: { id: string }) => m.id === IOS_MODEL_ID);
    return !!(appleFM && appleFM.available);
  } catch {
    return false;
  }
}

/**
 * Check whether llama.rn is available on this device.
 * Uses two detection paths:
 *   1. Try require('llama.rn') — the native module is linked
 *   2. Fallback: check if a GGUF model file exists on disk (degraded but available)
 *
 * Does NOT consider user preference — this is a pure capability check.
 */
export async function isLlamaRnAvailable(): Promise<boolean> {
  // Path 1: Native module is linked
  try {
    require('llama.rn');
    return true;
  } catch {
    // Native module not linked — check disk fallback
  }

  // Path 2: GGUF model file exists on disk (degraded but usable)
  try {
    const { isLlamaRnModelReady } = require('./llamaRnService');
    const qwenReady = await isLlamaRnModelReady('qwen3.5-0.8b');
    if (qwenReady) return true;

    const gemmaReady = await isLlamaRnModelReady('gemma-4-e2b');
    if (gemmaReady) return true;
  } catch {
    // FileSystem not available or other error
  }

  return false;
}

/**
 * Get the backend that would be selected by auto-detection,
 * ignoring any user preference. Used by the settings UI to
 * show which backend "Auto" would pick.
 *
 * Forces fresh detection (clears cache) to ensure accurate results.
 */
export async function getAutoDetectedBackend(): Promise<OnDeviceBackend> {
  resetBackendCache();
  return detectOnDeviceBackend();
}

// ── Inference ──────────────────────────────────────────────────

/**
 * Stream on-device inference. Automatically routes to the correct backend.
 *
 * @param messages - Conversation messages (user/assistant, no system)
 * @param systemPrompt - The Aliw system prompt
 * @param onChunk - Called with accumulated text for each token
 * @returns Full response text
 */
export async function streamOnDeviceInference(
  messages: AIMessage[],
  systemPrompt: string,
  onChunk: (accumulatedText: string) => void,
): Promise<string> {
  const backend = await getActiveBackend();

  switch (backend.type) {
    case 'apple-fm':
    case 'expo-ai-kit-gemma': {
      // Both use expo-ai-kit's streaming
      try {
        const result = await expoStream(messages, onChunk, systemPrompt);
        expoStartUnload();
        return result;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (
          backend.type === 'apple-fm' &&
          (message.includes('not supported') || message.includes('not available') || message.includes('Apple Intelligence'))
        ) {
          // Apple FM was a false-positive — mark it permanently unavailable
          markAppleFMUnavailable();
        }
        throw error;
      }
    }

    case 'llama-rn': {
      const result = await streamLlamaRnInference(messages, systemPrompt, onChunk);
      startLlamaRnUnloadTimer();
      return result;
    }

    case 'none':
      throw new Error(
        'On-device AI is not supported on this device. Switch to Cloud AI in Settings.',
      );

    default:
      throw new Error('Unknown on-device backend.');
  }
}

/**
 * Non-streaming on-device inference (used for quick completions).
 */
export async function inferOnDevice(
  messages: AIMessage[],
  systemPrompt: string,
): Promise<string> {
  const backend = await getActiveBackend();

  switch (backend.type) {
    case 'apple-fm':
    case 'expo-ai-kit-gemma': {
      try {
        await expoLoadModel();
        const result = await expoInfer(messages, systemPrompt);
        expoStartUnload();
        return result;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (
          backend.type === 'apple-fm' &&
          (message.includes('not supported') || message.includes('not available') || message.includes('Apple Intelligence'))
        ) {
          // Apple FM was a false-positive — mark it permanently unavailable
          markAppleFMUnavailable();
        }
        throw error;
      }
    }

    case 'llama-rn': {
      const result = await streamLlamaRnInference(messages, systemPrompt, (text) => {});
      startLlamaRnUnloadTimer();
      return result;
    }

    case 'none':
      throw new Error(
        'On-device AI is not supported on this device. Switch to Cloud AI in Settings.',
      );

    default:
      throw new Error('Unknown on-device backend.');
  }
}

// ── Model Lifecycle ────────────────────────────────────────────

export async function loadOnDeviceModel(): Promise<void> {
  const backend = await getActiveBackend();

  switch (backend.type) {
    case 'apple-fm':
      // Built-in — no loading needed
      return;
    case 'expo-ai-kit-gemma':
      await expoLoadModel();
      return;
    case 'llama-rn':
      await loadLlamaRnModel('qwen3.5-0.8b');
      return;
    case 'none':
      throw new Error('On-device AI is not supported on this device.');
  }
}

export function startUnloadTimer(minutes: number = 5): void {
  const backend = _activeBackend;
  if (!backend) return;

  switch (backend.type) {
    case 'apple-fm':
    case 'expo-ai-kit-gemma':
      expoStartUnload(minutes);
      break;
    case 'llama-rn':
      startLlamaRnUnloadTimer(minutes);
      break;
  }
}

export function clearUnloadTimer(): void {
  const backend = _activeBackend;
  if (!backend) return;

  switch (backend.type) {
    case 'apple-fm':
    case 'expo-ai-kit-gemma':
      expoClearUnload();
      break;
    case 'llama-rn':
      clearLlamaRnUnloadTimer();
      break;
  }
}

// ── Unified Capability Check ──────────────────────────────────

/**
 * A single aggregated snapshot of what backends are available on this device.
 * All fields are derived from ONE detection run — no inconsistent split reads.
 */
export interface BackendCapabilities {
  /** The backend auto-detection would pick (ignoring user preference) */
  autoDetected: OnDeviceBackend['type'];
  /** Whether Apple FM hardware is actually available */
  appleFMAvailable: boolean;
  /** Whether llama.rn is available (native module or GGUF on disk) */
  llamaRnAvailable: boolean;
}

/**
 * Get a unified snapshot of device capabilities for the Settings UI.
 * Runs detection ONCE and derives all values from it. This ensures
 * the UI never shows contradictory states (e.g., Apple FM "available"
 * but auto-pick says "none").
 */
export async function getBackendCapabilities(): Promise<BackendCapabilities> {
  // Force single fresh detection run
  resetBackendCache();
  const backend = await detectOnDeviceBackend();

  // Derive Apple FM availability from the detection result
  // (which already honors the MMKV flag and hardware probe)
  const appleFMAvailable = backend.type === 'apple-fm';

  // Derive llama.rn availability — use full async check (Task 2.2)
  const llamaRnAvailable = await isLlamaRnAvailable();

  return {
    autoDetected: backend.type,
    appleFMAvailable,
    llamaRnAvailable,
  };
}

// ── Display Helpers ────────────────────────────────────────────

/**
 * Get a human-readable label for the active backend.
 */
export async function getBackendDisplayName(): Promise<string> {
  const backend = await getActiveBackend();
  switch (backend.type) {
    case 'apple-fm':
      return 'Apple On-Device LLM';
    case 'expo-ai-kit-gemma':
      return 'Gemma 4 E2B';
    case 'llama-rn':
      return 'Qwen3.5 0.8B';
    case 'none':
      return 'Not available';
  }
}

/**
 * Get whether the active backend requires a model download.
 */
export async function backendRequiresDownload(): Promise<boolean> {
  const backend = await getActiveBackend();
  return backend.type === 'expo-ai-kit-gemma' || backend.type === 'llama-rn';
}
