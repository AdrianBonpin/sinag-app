/**
 * On-Device Inference Service
 *
 * Delegates to the aiKit service which wraps expo-ai-kit.
 * This module provides the public API consumed by chat.tsx and
 * other components. All platform-specific logic lives in aiKit.ts.
 */

import type { AIMessage } from './types';
import {
  loadOnDeviceModel,
  streamOnDeviceInference,
  inferOnDevice,
  startModelUnloadTimer,
  clearModelUnloadTimer,
} from './aiKit';

// ── Re-exports from aiKit ────────────────────────────────────────

export { checkOnDeviceAvailability as isOnDeviceInferenceAvailable } from './aiKit';
export { startModelUnloadTimer as startUnloadTimer } from './aiKit';
export { clearModelUnloadTimer } from './aiKit';

// ── Convenience Methods ──────────────────────────────────────────

/**
 * Run on-device inference with the active model.
 * Loads the model if needed, runs inference, and starts the unload timer.
 */
export async function inferLocal(
  messages: AIMessage[],
  systemPrompt: string,
): Promise<string> {
  await loadOnDeviceModel();
  try {
    const result = await inferOnDevice(messages, systemPrompt);
    startModelUnloadTimer();
    return result;
  } catch (error) {
    clearModelUnloadTimer();
    throw error;
  }
}

/**
 * Stream on-device inference, calling onChunk for each token fragment.
 * Loads the model if needed, streams inference, and starts the unload timer.
 */
export async function streamLocalInference(
  messages: AIMessage[],
  onChunk: (text: string) => void,
  systemPrompt: string,
): Promise<string> {
  await loadOnDeviceModel();
  try {
    const result = await streamOnDeviceInference(messages, onChunk, systemPrompt);
    startModelUnloadTimer();
    return result;
  } catch (error) {
    clearModelUnloadTimer();
    throw error;
  }
}