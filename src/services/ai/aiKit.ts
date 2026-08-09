/**
 * expo-ai-kit Service Wrapper
 *
 * Provides a unified interface for on-device AI inference via expo-ai-kit.
 * Handles platform branching (iOS 26+ vs Android), model lifecycle,
 * and streaming.
 */

import { Platform } from 'react-native';
import {
  isAvailable,
  getBuiltInModels,
  sendMessage,
  streamMessage,
  downloadModel,
  deleteModel,
  setModel,
  unloadModel,
  getDownloadableModels,
  type LLMMessage,
  type LLMStreamEvent,
  ModelError,
} from 'expo-ai-kit';
import type { AIMessage, OnDeviceModelStatus, OnDeviceBackend } from './types';
import { storageUtils } from '@/src/services/storage';
import { useDownloadStore, classifyError } from '@/src/stores/downloadStore';
import {
  ANDROID_MODEL_ID,
  IOS_MODEL_ID,
  MODEL_DISPLAY_NAME,
  DOWNLOAD_STATE_KEY,
  MAX_INFERENCE_RETRIES,
} from './constants';

// ── Platform Detection ────────────────────────────────────────────

/**
 * Returns the appropriate model ID for the current platform's detected backend.
 * Uses backend detection instead of iOS version guessing.
 */
export async function getPlatformModelIdAsync(): Promise<string | null> {
  const backend = await detectOnDeviceBackend();
  switch (backend.type) {
    case 'apple-fm':
      return IOS_MODEL_ID;
    case 'expo-ai-kit-gemma':
      return ANDROID_MODEL_ID;
    case 'llama-rn':
      // llama.rn manages its own model loading, not via expo-ai-kit setModel
      return null;
    case 'none':
      return null;
    default:
      return null;
  }
}

/**
 * @deprecated Use getPlatformModelIdAsync() instead
 */
export function getPlatformModelId(): string | null {
  if (Platform.OS === 'android') {
    return ANDROID_MODEL_ID;
  }
  // iOS — can't determine without async detection
  return null;
}

/**
 * Returns true if the detected on-device backend requires a model download.
 * IMPORTANT: This is now async because it relies on detectOnDeviceBackend().
 *
 * For backwards compatibility with sync callers, prefer using
 * backendRequiresDownload() from onDeviceService.ts instead.
 */
export async function platformRequiresDownloadAsync(): Promise<boolean> {
  const backend = await detectOnDeviceBackend();
  return backend.type === 'expo-ai-kit-gemma' || backend.type === 'llama-rn';
}

/**
 * @deprecated Use platformRequiresDownloadAsync() or backendRequiresDownload() from onDeviceService.ts
 * Synchronous version that returns a conservative estimate.
 * Returns true only on Android (Gemma always needs download).
 * On iOS, returns false because the download requirement depends on
 * the detected backend, which requires an async check.
 */
export function platformRequiresDownload(): boolean {
  if (Platform.OS === 'android') {
    return true;
  }
  // iOS — conservative: return false.
  // Callers should use backendRequiresDownload() from onDeviceService.ts
  // for the actual async check.
  return false;
}

// ── Backend Detection ──────────────────────────────────────────────

/**
 * Cached backend detection result. Initialized once on first call.
 */
/**
 * Probe whether Apple FM actually works on this device's hardware.
 * `isAvailable()` may return true on iOS 26+ even without Apple Intelligence
 * hardware. This sends a minimal inference to verify real support.
 *
 * Returns true if Apple FM is genuinely usable, false otherwise.
 */
async function probeAppleFMHardware(): Promise<boolean> {
  try {
    const response = await sendMessage(
      [{ role: 'user', content: '.' }],
      { systemPrompt: '' }
    );
    // Any successful response means the hardware is supported
    return !!response.text;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (
      message.includes('not supported') ||
      message.includes('device does not support') ||
      message.includes('Apple Intelligence')
    ) {
      // Confirmed: this device lacks Apple Intelligence hardware
      markAppleFMUnavailable();
      return false;
    }
    // Unknown error — assume unavailable to be safe
    return false;
  }
}

let _cachedBackend: OnDeviceBackend | null = null;

/** MMKV key for persisted Apple FM unavailability flag */
const APPLE_FM_UNAVAILABLE_KEY = 'apple-fm-confirmed-unavailable' as const;

export function isAppleFMConfirmedUnavailable(): boolean {
  try {
    return storageUtils.get<boolean>(APPLE_FM_UNAVAILABLE_KEY) === true;
  } catch {
    return false;
  }
}

function setAppleFMConfirmedUnavailable(): void {
  storageUtils.set(APPLE_FM_UNAVAILABLE_KEY, true);
}

/**
 * Detect which on-device inference backend is available on this device.
 * Result is cached — only runs the detection logic once per app launch.
 *
 * Detection order on iOS:
 *   1. Try llama.rn
 *      - Available → { type: 'llama-rn' }  (preferred — works on all iOS devices)
 *      - Not available → fall through to Apple FM
 *   2. Check Apple FM (skip if previously confirmed unavailable)
 *      - apple-fm.available === true → { type: 'apple-fm' }
 *      - Otherwise → { type: 'none' }
 *
 * On Android:
 *   1. If expo-ai-kit isAvailable() → { type: 'expo-ai-kit-gemma' }
 *   2. Otherwise → { type: 'none' }
 *
 * IMPORTANT: iOS version is NOT used to gate Apple FM availability.
 */
export async function detectOnDeviceBackend(): Promise<OnDeviceBackend> {
  if (_cachedBackend) return _cachedBackend;

  // ── iOS ─────────────────────────────────────────────────────────
  if (Platform.OS === 'ios') {
    // Step 1: llama.rn (PREFERRED — universal, works on ALL iOS devices)
    try {
      const { initLlama } = require('llama.rn');
      // Quick smoke test — if the module can be required, it's available
      _cachedBackend = { type: 'llama-rn' };
      return _cachedBackend;
    } catch {
      // llama.rn not available — fall through to Apple FM
    }

    // Step 2: Apple FM (fallback — only for Apple Intelligence-capable hardware)
    if (!isAppleFMConfirmedUnavailable()) {
      try {
        const available = await isAvailable();
        if (available) {
          const builtInModels = await getBuiltInModels();
          const appleFM = builtInModels.find(
            (m: { id: string }) => m.id === IOS_MODEL_ID
          );
          if (appleFM && appleFM.available) {
            // Hardware probe: verify Apple FM actually works on this device
            const works = await probeAppleFMHardware();
            if (works) {
              _cachedBackend = { type: 'apple-fm' };
              return _cachedBackend;
            }
            // Probe failed — fall through to none
          }
        }
      } catch {
        // isAvailable or getBuiltInModels may throw
      }
    }

    // Step 3: Nothing available
    _cachedBackend = { type: 'none' };
    return _cachedBackend;
  }

  // ── Android ─────────────────────────────────────────────────────
  if (Platform.OS === 'android') {
    try {
      const available = await isAvailable();
      if (available) {
        _cachedBackend = { type: 'expo-ai-kit-gemma' };
        return _cachedBackend;
      }
    } catch {
      // isAvailable may throw if native module not linked
    }
    _cachedBackend = { type: 'none' };
    return _cachedBackend;
  }

  // ── Web / other ────────────────────────────────────────────────
  _cachedBackend = { type: 'none' };
  return _cachedBackend;
}

/**
 * Reset the cached backend (useful for testing or after dependency changes).
 */
export function resetBackendCache(): void {
  _cachedBackend = null;
}

/**
 * Mark Apple FM as confirmed unavailable on this device.
 * Clears the backend cache so the next call to detectOnDeviceBackend()
 * will skip Apple FM and fall through to llama.rn.
 *
 * Call this after an Apple FM inference fails with a device-support error.
 */
export function markAppleFMUnavailable(): void {
  setAppleFMConfirmedUnavailable();
  resetBackendCache();
}

// ── Availability Check ─────────────────────────────────────────────

/**
 * Check whether on-device AI is available on this device.
 * Delegates to expo-ai-kit's isAvailable().
 */
export async function checkOnDeviceAvailability(): Promise<boolean> {
  try {
    return await isAvailable();
  } catch {
    return false;
  }
}

// ── Model Management ──────────────────────────────────────────────

/**
 * Get the current download status of the on-device model.
 * On iOS, delegates to the detected backend's model status.
 * On Android, uses expo-ai-kit's getDownloadableModels.
 */
export async function getModelStatus(): Promise<OnDeviceModelStatus> {
  const backend = await detectOnDeviceBackend();

  switch (backend.type) {
    case 'apple-fm':
      return 'ready'; // Built-in, always ready

    case 'llama-rn': {
      // llama.rn model status is managed by llamaRnService
      const { isLlamaRnModelReady, getActiveLlamaRnModel } = require('./llamaRnService');
      const activeModel = getActiveLlamaRnModel() ?? 'qwen3.5-0.8b';
      const ready = await isLlamaRnModelReady(activeModel);
      return ready ? 'ready' : 'not-downloaded';
    }

    case 'expo-ai-kit-gemma': {
      try {
        const models = await getDownloadableModels();
        const gemmaModel = models.find((m: { id: string }) => m.id === ANDROID_MODEL_ID);
        if (gemmaModel) {
          return gemmaModel.status as OnDeviceModelStatus;
        }
        return 'not-downloaded';
      } catch {
        const state = storageUtils.get<{ status: OnDeviceModelStatus }>(DOWNLOAD_STATE_KEY);
        return state?.status ?? 'not-downloaded';
      }
    }

    case 'none':
      return 'not-downloaded';

    default:
      return 'not-downloaded';
  }
}

/**
 * Download the on-device model with progress tracking.
 * Only applicable on Android / iOS < 26.
 * Persists progress to MMKV for crash recovery.
 */
export async function downloadOnDeviceModel(
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const requiresDownload = await platformRequiresDownloadAsync();
  if (!requiresDownload) {
    // No download needed for this backend
    return;
  }

  const modelId = getPlatformModelId();
  if (!modelId) {
    // No downloadable model for this platform
    return;
  }

  // Persist starting state
  storageUtils.set(DOWNLOAD_STATE_KEY, {
    status: 'downloading',
    fraction: 0,
    lastUpdated: new Date().toISOString(),
  });

  let retries = 0;

  const attempt = async (): Promise<void> => {
    try {
      await downloadModel(ANDROID_MODEL_ID, {
        onProgress: (progress: number) => {
          onProgress?.(progress);
          storageUtils.set(DOWNLOAD_STATE_KEY, {
            status: 'downloading' as OnDeviceModelStatus,
            fraction: progress,
            lastUpdated: new Date().toISOString(),
          });
        },
      });

      // Download succeeded
      storageUtils.set(DOWNLOAD_STATE_KEY, {
        status: 'ready' as OnDeviceModelStatus,
        fraction: 1,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      const store = useDownloadStore.getState();
      if (error instanceof ModelError) {
        const classified = classifyError(error, 'gemma');
        store.setError(classified);
        switch (error.code) {
          case 'DOWNLOAD_STORAGE_FULL':
            storageUtils.set(DOWNLOAD_STATE_KEY, {
              status: 'error' as OnDeviceModelStatus,
              fraction: 0,
              lastUpdated: new Date().toISOString(),
            });
            throw new Error(classified.message);
          case 'DOWNLOAD_CORRUPT':
          case 'DOWNLOAD_FAILED':
            retries++;
            if (retries < MAX_INFERENCE_RETRIES) {
              const delay = Math.min(1000 * Math.pow(2, retries), 60000);
              await new Promise((r) => setTimeout(r, delay));
              return attempt();
            }
            throw new Error(classified.message);
          default:
            throw new Error(classified.message);
        }
      }
      const classified = classifyError(error, 'gemma');
      store.setError(classified);
      throw error;
    }
  };

  return attempt();
}

/**
 * Delete the on-device model from disk.
 */
export async function deleteOnDeviceModel(): Promise<void> {
  const requiresDownload = await platformRequiresDownloadAsync();
  if (!requiresDownload) {
    // No model to delete for this backend
    return;
  }

  try {
    await deleteModel(ANDROID_MODEL_ID);
    storageUtils.set(DOWNLOAD_STATE_KEY, {
      status: 'not-downloaded' as OnDeviceModelStatus,
      fraction: 0,
      lastUpdated: new Date().toISOString(),
    });
  } catch {
    // Best effort — clear state even if delete fails
    storageUtils.set(DOWNLOAD_STATE_KEY, {
      status: 'not-downloaded' as OnDeviceModelStatus,
      fraction: 0,
      lastUpdated: new Date().toISOString(),
    });
  }
}

/**
 * Load (activate) the on-device model for inference.
 * Must be called before sendMessage/streamMessage.
 *
 * On iOS 26+, Apple Foundation Models are always available by default,
 * so setModel() is skipped (the native iOS module only accepts 1 arg
 * for built-in models, and the JS bridge passes 3).
 * On Android, we must call setModel('gemma-e2b') to load the model.
 */
export async function loadOnDeviceModel(): Promise<void> {
  // Apple FM uses built-in models — no setModel needed.
  // The default behavior when setModel was never called uses the built-in model.
  const requiresDownload = await platformRequiresDownloadAsync();
  if (!requiresDownload) {
    return;
  }

  const modelId = await getPlatformModelIdAsync();
  if (!modelId) {
    throw new Error(
      'On-device AI is not available on this device. Switch to Cloud AI in Settings or download Qwen from Settings.'
    );
  }

  try {
    await setModel(modelId);
  } catch (error) {
    if (error instanceof ModelError) {
      switch (error.code) {
        case 'MODEL_NOT_DOWNLOADED':
          throw new Error(
            'Model not downloaded. Download it in Settings first.'
          );
        case 'MODEL_LOAD_FAILED':
          throw new Error(
            'Failed to load the model. Try restarting the app.'
          );
        case 'INFERENCE_OOM':
          throw new Error(
            'Your device ran out of memory. Try closing other apps.'
          );
        case 'DEVICE_NOT_SUPPORTED':
          throw new Error(
            'On-device AI is not supported on this device.'
          );
        default:
          throw new Error(`Model error: ${error.message}`);
      }
    }
    throw error;
  }
}

/**
 * Unload the on-device model from memory.
 */
export async function unloadOnDeviceModel(): Promise<void> {
  try {
    await unloadModel();
  } catch {
    // Best effort
  }
}

// ── Inference ──────────────────────────────────────────────────────

/** Unload timer handle */
let unloadTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Send messages to the on-device model and get a complete response.
 * Loads the model if not already loaded.
 */
export async function inferOnDevice(
  messages: AIMessage[],
  systemPrompt: string,
): Promise<string> {
  const llmMessages: LLMMessage[] = messages
    .filter((m) => m.role !== 'tool')
    .map((m) => ({
      role: m.role as 'system' | 'user' | 'assistant',
      content: m.content,
    }));

  const response = await sendMessage(llmMessages, {
    systemPrompt,
  });

  return response.text;
}

/**
 * Stream messages to the on-device model, calling onChunk for each token.
 * Loads the model if not already loaded.
 * Returns the full accumulated text.
 */
export async function streamOnDeviceInference(
  messages: AIMessage[],
  onChunk: (text: string) => void,
  systemPrompt: string,
): Promise<string> {
  const llmMessages: LLMMessage[] = messages
    .filter((m) => m.role !== 'tool')
    .map((m) => ({
      role: m.role as 'system' | 'user' | 'assistant',
      content: m.content,
    }));

  const { promise } = streamMessage(
    llmMessages,
    (event: LLMStreamEvent) => {
      onChunk(event.accumulatedText);
    },
    { systemPrompt }
  );

  const response = await promise;
  return response.text;
}

/**
 * Start the auto-unload timer for the on-device model.
 * Called after inference completes.
 */
export function startModelUnloadTimer(
  minutes: number = 2,
): void {
  clearModelUnloadTimer();
  unloadTimer = setTimeout(() => {
    unloadOnDeviceModel().catch(() => {});
    unloadTimer = null;
  }, minutes * 60 * 1000);
}

/**
 * Clear the auto-unload timer.
 */
export function clearModelUnloadTimer(): void {
  if (unloadTimer) {
    clearTimeout(unloadTimer);
    unloadTimer = null;
  }
}

/**
 * Get the display name for the current platform's model.
 * Uses the detected backend instead of iOS version guessing.
 */
export async function getModelDisplayNameAsync(): Promise<string> {
  const backend = await detectOnDeviceBackend();
  switch (backend.type) {
    case 'apple-fm':
      return 'Apple On-Device LLM';
    case 'expo-ai-kit-gemma':
      return MODEL_DISPLAY_NAME;
    case 'llama-rn':
      return 'Qwen3.5 0.8B';
    default:
      return MODEL_DISPLAY_NAME;
  }
}

/**
 * Check available disk space before starting a download.
 * Returns true if enough space, false otherwise.
 */
export async function checkDiskSpace(): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const FileSystem = require('expo-file-system/legacy');
    const freeSpace = await FileSystem.getFreeDiskStorageAsync();
    // Need 1.5x model size as headroom
    return freeSpace > 2_764_000_000 * 1.5;
  } catch {
    // If we can't check, allow the attempt
    return true;
  }
}