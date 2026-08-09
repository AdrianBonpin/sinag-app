/**
 * Model Catalog Service (Simplified)
 *
 * No longer maintains a multi-model catalog. The on-device model is
 * determined by platform (expo-ai-kit handles this). This module
 * provides backward-compatible exports consumed by other files.
 *
 * For the actual model management, see aiKit.ts.
 */

import { ANDROID_MODEL_ID, MODEL_DISPLAY_NAME, MODEL_SIZE_BYTES } from './constants';

/** Display name for the on-device model */
export function getModelDisplayName(): string {
  return MODEL_DISPLAY_NAME;
}

/** Get the model ID for the current platform (backward compat) */
export function getDefaultModelId(): string {
  return ANDROID_MODEL_ID;
}

/**
 * Get the approximate model size for display.
 * Used by onboarding and settings for "N GB" labels.
 */
export function getModelSize(): number {
  return MODEL_SIZE_BYTES;
}

/**
 * Backward-compatible formatBytes.
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const k = 1024;
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const size = bytes / Math.pow(k, i);
  const formatted = i >= 2 ? size.toFixed(2) : size.toFixed(0);
  return `${formatted} ${units[i]}`;
}

/** Re-export for backward compat */
export { MODEL_DISPLAY_NAME, MODEL_SIZE_BYTES } from './constants';