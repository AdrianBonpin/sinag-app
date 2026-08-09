/**
 * Model Manager (Simplified)
 *
 * Delegates to expo-ai-kit for download/delete/status.
 * Provides backward-compatible exports consumed by UI components.
 */

import type { OnDeviceModelStatus } from './types';
import {
  getModelStatus as getAiKitModelStatus,
  downloadOnDeviceModel,
  deleteOnDeviceModel,
  checkDiskSpace,
  getModelDisplayNameAsync,
} from './aiKit';
import { MODEL_SIZE_BYTES } from './constants';
import {
  isLlamaRnModelReady,
  getLlamaRnModelPath,
  loadLlamaRnModel,
  type LlamaRnModel,
} from './llamaRnService';
import {
  LLAMA_RN_DEFAULT_MODEL_ID,
  LLAMA_RN_DEFAULT_DOWNLOAD_URL,
  LLAMA_RN_DEFAULT_SIZE_BYTES,
  LLAMA_RN_DEFAULT_MIN_DISK_SPACE,
  LLAMA_RN_GEMMA_MODEL_ID,
  LLAMA_RN_GEMMA_SIZE_BYTES,
  LLAMA_RN_GEMMA_MIN_DISK_SPACE,
} from './constants';
import { useDownloadStore, classifyError } from '@/src/stores/downloadStore';

// ── Backward-compatible types ─────────────────────────────────────

export type DownloadProgressCallback = (progress: {
  bytesWritten: number;
  totalBytes: number;
  fraction: number;
}) => void;

// ── Status ────────────────────────────────────────────────────────

/**
 * Get the status of the on-device model.
 * Wraps aiKit.getModelStatus() for backward compatibility.
 */
export async function getModelStatus(): Promise<OnDeviceModelStatus> {
  return getAiKitModelStatus();
}

/**
 * Check if the on-device model is downloaded.
 */
export async function isModelDownloaded(): Promise<boolean> {
  const status = await getModelStatus();
  return status === 'ready';
}

// ── Download ──────────────────────────────────────────────────────

/**
 * Download the on-device model.
 * Converts the fraction-based progress callback to bytes-based for backward compat.
 */
export async function downloadModel(
  onProgress?: DownloadProgressCallback,
): Promise<void> {
  const store = useDownloadStore.getState();

  // Phase: checking space
  store.setPhase('checking-space');
  const hasSpace = await checkDiskSpace();
  if (!hasSpace) {
    store.setError({
      code: 'no-space',
      message: 'Not enough storage. Free up at least 3 GB and try again.',
      canRetry: false,
      canResume: false,
    });
    throw new Error('Not enough storage. Free up at least 3 GB and try again.');
  }

  // Phase: connecting
  store.setPhase('connecting');
  store.setProgress(0, MODEL_SIZE_BYTES, 0);

  try {
    await downloadOnDeviceModel((fraction: number) => {
      const bytesWritten = Math.round(fraction * MODEL_SIZE_BYTES);
      store.setProgress(bytesWritten, MODEL_SIZE_BYTES, fraction);
      onProgress?.({
        bytesWritten,
        totalBytes: MODEL_SIZE_BYTES,
        fraction,
      });
    });
  } catch (e) {
    const classified = classifyError(e, 'gemma');
    store.setError(classified);
    throw e;
  }

  // Phase: ready
  store.setPhase('ready');

  // Update settings store
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useSettingsStore } = require('@/src/stores/settingsStore');
  useSettingsStore.getState().setAIModelDownloaded(true);
}

// ── Delete ─────────────────────────────────────────────────────────

/**
 * Delete the on-device model from disk.
 */
export async function deleteModel(): Promise<void> {
  await deleteOnDeviceModel();

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useSettingsStore } = require('@/src/stores/settingsStore');
  useSettingsStore.getState().setAIModelDownloaded(false);
}

// ── llama.rn Model Management ─────────────────────────────────────

/**
 * Download any llama.rn GGUF model from HuggingFace.
 */
export async function downloadLlamaRnModel(
  modelId: LlamaRnModel,
  downloadUrl: string,
  expectedSizeBytes: number,
  minDiskSpace: number,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const store = useDownloadStore.getState();

  // Phase: checking space
  store.setPhase('checking-space');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const FileSystem = require('expo-file-system/legacy');
    const freeSpace = await FileSystem.getFreeDiskStorageAsync();
    if (freeSpace < minDiskSpace) {
      store.setError({
        code: 'no-space',
        message: `Not enough storage. Free up at least ${formatBytes(minDiskSpace)} and try again.`,
        canRetry: false,
        canResume: false,
      });
      throw new Error('Not enough storage space.');
    }
  } catch (e) {
    if (e instanceof Error && e.message.includes('Not enough storage')) throw e;
    // If we can't check, proceed anyway
  }

  // Phase: connecting
  store.setPhase('connecting');

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const FileSystem = require('expo-file-system/legacy');
  const targetPath = getLlamaRnModelPath(modelId);
  const targetDir = targetPath.substring(0, targetPath.lastIndexOf('/'));
  await FileSystem.makeDirectoryAsync(targetDir, { intermediates: true });

  store.setProgress(0, expectedSizeBytes, 0);

  // Phase: downloading
  store.setPhase('downloading');

  const headers: Record<string, string> = {
    'User-Agent': 'SinagBibleApp/1.0',
    'Accept': '*/*',
  };

  const downloadResumable = FileSystem.createDownloadResumable(
    downloadUrl,
    targetPath,
    { headers },
    (progress: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => {
      const fraction = progress.totalBytesExpectedToWrite > 0
        ? progress.totalBytesWritten / progress.totalBytesExpectedToWrite
        : 0;
      onProgress?.(fraction);
      store.setProgress(
        progress.totalBytesWritten,
        progress.totalBytesExpectedToWrite,
        fraction,
      );
    },
  );

  try {
    const result = await downloadResumable.downloadAsync();
    if (!result || result.status !== 200) {
      throw new Error('Download failed. Server returned an unexpected response.');
    }
  } catch (e) {
    const classified = classifyError(e, 'llama-rn');
    store.setError(classified);
    throw e;
  }

  // Phase: verifying
  store.setPhase('verifying');

  const fileInfo = await FileSystem.getInfoAsync(targetPath);
  if (!fileInfo.exists || !fileInfo.size || fileInfo.size < expectedSizeBytes * 0.9) {
    await FileSystem.deleteAsync(targetPath, { idempotent: true });
    const classified = classifyError(
      new Error('Download incomplete. File is missing or too small.'),
      'llama-rn',
    );
    store.setError(classified);
    throw new Error(classified.message);
  }

  // Verify GGUF magic bytes
  try {
    const headerB64 = await FileSystem.readAsStringAsync(targetPath, {
      encoding: FileSystem.EncodingType.Base64,
      length: 8,
      position: 0,
    });
    if (!headerB64?.startsWith('R0dVRg')) {
      await FileSystem.deleteAsync(targetPath, { idempotent: true });
      throw new Error('Download verification failed. File may be corrupted.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('verification')) {
      store.setError(classifyError(err, 'llama-rn'));
      throw err;
    }
  }

  // Done
  store.setPhase('ready');
}

/**
 * Download the default model (Qwen3.5 0.8B).
 */
export async function downloadDefaultLlamaRnModel(
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const store = useDownloadStore.getState();
  (store as any).activeBackend = 'llama-rn';
  await downloadLlamaRnModel(
    'qwen3.5-0.8b',
    LLAMA_RN_DEFAULT_DOWNLOAD_URL,
    LLAMA_RN_DEFAULT_SIZE_BYTES,
    LLAMA_RN_DEFAULT_MIN_DISK_SPACE,
    onProgress,
  );
}

/**
 * Download Gemma 4 E2B (optional upgrade).
 */
export async function downloadGemmaLlamaRnModel(
  downloadUrl: string,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const store = useDownloadStore.getState();
  (store as any).activeBackend = 'llama-rn';
  await downloadLlamaRnModel(
    'gemma-4-e2b',
    downloadUrl,
    LLAMA_RN_GEMMA_SIZE_BYTES,
    LLAMA_RN_GEMMA_MIN_DISK_SPACE,
    onProgress,
  );
}

/**
 * Delete a llama.rn model from disk.
 */
export async function deleteLlamaRnModel(modelId: LlamaRnModel): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const FileSystem = require('expo-file-system/legacy');
  const path = getLlamaRnModelPath(modelId);
  await FileSystem.deleteAsync(path, { idempotent: true });
  useDownloadStore.getState().reset();
}

export { isLlamaRnModelReady };

// ── Display Helpers ────────────────────────────────────────────────

/**
 * Format bytes as human-readable string.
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

/**
 * Get the model size on disk (approximate).
 * Returns the catalog size if not yet downloaded.
 */
export async function getModelFileSize(): Promise<number> {
  const status = await getModelStatus();
  if (status === 'ready') {
    return MODEL_SIZE_BYTES;
  }
  return 0;
}

/**
 * Get the model display name.
 */
export { getModelDisplayNameAsync };