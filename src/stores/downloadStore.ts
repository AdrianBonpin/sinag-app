/**
 * Download Store
 *
 * Single source of truth for AI model download state.
 * Service functions write to this store via getState().
 * UI surfaces subscribe via useDownloadStore() hook.
 *
 * No React or React Native imports — callable from pure TS services.
 */

import { create } from 'zustand';
import { storageUtils } from '@/src/services/storage';

// ── Types ──────────────────────────────────────────────────────

export type DownloadPhase =
  | 'idle'
  | 'checking-space'
  | 'connecting'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'error';

export type DownloadErrorCode =
  | 'no-space'
  | 'no-connection'
  | 'interrupted'
  | 'verification-failed'
  | 'server-error'
  | 'unknown';

export interface DownloadError {
  code: DownloadErrorCode;
  message: string;
  canRetry: boolean;
  canResume: boolean;
}

export interface DownloadState {
  activeBackend: 'gemma' | 'qwen' | 'llama-rn' | null;
  phase: DownloadPhase;
  bytesWritten: number;
  totalBytes: number;
  fraction: number;
  bytesPerSecond: number;
  estimatedSecondsRemaining: number | null;
  resumedFromBytes: number;
  error: DownloadError | null;
  lastUpdatedAt: string;
}

interface DownloadActions {
  setPhase: (phase: DownloadPhase) => void;
  setProgress: (bytesWritten: number, totalBytes: number, fraction: number) => void;
  setError: (error: DownloadError) => void;
  reset: () => void;
  hydrateFromMMKV: () => void;
}

// ── MMKV Keys (match existing constants) ─────────────────────

const DOWNLOAD_STATE_KEY_GEMMA = 'ai-model-download-state';
const DOWNLOAD_STATE_KEY_QWEN = 'ai-model-download-state-qwen';

// ── Speed Computation: Ring Buffer ───────────────────────────

interface SpeedSample {
  timestamp: number;
  bytes: number;
}

const MAX_SPEED_SAMPLES = 5;
const SPEED_SAMPLE_MIN_BYTES_DELTA = 1024; // 1 KB — ignore if too small

// Module-level ring buffer (not in Zustand state — performance)
let _speedSamples: SpeedSample[] = [];

function computeSpeed(bytesWritten: number, totalBytes: number): { bytesPerSecond: number; estimatedSecondsRemaining: number | null } {
  const now = Date.now();
  _speedSamples.push({ timestamp: now, bytes: bytesWritten });

  // Keep only last N samples
  if (_speedSamples.length > MAX_SPEED_SAMPLES) {
    _speedSamples = _speedSamples.slice(-MAX_SPEED_SAMPLES);
  }

  // Need at least 4 samples covering at least 1 KB delta
  if (_speedSamples.length < 4) {
    return { bytesPerSecond: 0, estimatedSecondsRemaining: null };
  }

  const oldest = _speedSamples[0];
  const newest = _speedSamples[_speedSamples.length - 1];
  const elapsedSeconds = (newest.timestamp - oldest.timestamp) / 1000;
  const bytesDelta = newest.bytes - oldest.bytes;

  if (elapsedSeconds <= 0 || bytesDelta < SPEED_SAMPLE_MIN_BYTES_DELTA) {
    return { bytesPerSecond: 0, estimatedSecondsRemaining: null };
  }

  const bytesPerSecond = Math.round(bytesDelta / elapsedSeconds);

  let estimatedSecondsRemaining: number | null = null;
  if (bytesPerSecond > 0 && totalBytes > bytesWritten) {
    const rawEta = Math.round((totalBytes - bytesWritten) / bytesPerSecond);
    estimatedSecondsRemaining = Math.min(rawEta, 5999); // cap at 99:59
  }

  return { bytesPerSecond, estimatedSecondsRemaining };
}

function resetSpeedBuffer(): void {
  _speedSamples = [];
}

// ── Error Classifier ─────────────────────────────────────────

/**
 * Classify a download error into a structured DownloadError.
 * Safe to call from any context (no React dependency).
 */
export function classifyError(err: unknown, backend: 'gemma' | 'qwen' | 'llama-rn'): DownloadError {
  const message = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = message.toLowerCase();

  // Gemma: ModelError codes
  if (backend === 'gemma') {
    if (lower.includes('storage_full') || lower.includes('storage') || lower.includes('space')) {
      return { code: 'no-space', message, canRetry: false, canResume: false };
    }
    if (lower.includes('download_corrupt') || lower.includes('corrupt')) {
      return { code: 'verification-failed', message, canRetry: true, canResume: false };
    }
    if (lower.includes('download_failed') || lower.includes('failed')) {
      return { code: 'no-connection', message, canRetry: true, canResume: true };
    }
  }

  // llama-rn: pattern-match error messages (same patterns as Qwen)
  if (backend === 'llama-rn') {
    if (lower.includes('storage') || lower.includes('space') || lower.includes('enough')) {
      return { code: 'no-space', message, canRetry: false, canResume: false };
    }
    if (lower.includes('cannot reach') || lower.includes('connection') || lower.includes('network') || lower.includes('timeout') || lower.includes('401') || lower.includes('403')) {
      return { code: 'no-connection', message, canRetry: true, canResume: true };
    }
    if (lower.includes('interrupted') || lower.includes('abort')) {
      return { code: 'interrupted', message, canRetry: true, canResume: true };
    }
    if (lower.includes('verification') || lower.includes('corrupt') || lower.includes('integrity') || lower.includes('checksum') || lower.includes('hash')) {
      return { code: 'verification-failed', message, canRetry: true, canResume: false };
    }
    if (lower.includes('server') || lower.includes('503') || lower.includes('502') || lower.includes('overloaded') || lower.includes('unavailable')) {
      return { code: 'server-error', message, canRetry: true, canResume: true };
    }
    return { code: 'unknown', message, canRetry: true, canResume: false };
  }

  // Qwen & generic: pattern-match error messages
  if (lower.includes('storage') || lower.includes('space') || lower.includes('enough')) {
    return { code: 'no-space', message, canRetry: false, canResume: false };
  }
  if (lower.includes('cannot reach') || lower.includes('connection') || lower.includes('network') || lower.includes('internet') || lower.includes('timeout')) {
    return { code: 'no-connection', message, canRetry: true, canResume: true };
  }
  if (lower.includes('interrupted') || lower.includes('abort')) {
    return { code: 'interrupted', message, canRetry: true, canResume: true };
  }
  if (lower.includes('verification') || lower.includes('corrupt') || lower.includes('integrity') || lower.includes('checksum') || lower.includes('hash')) {
    return { code: 'verification-failed', message, canRetry: true, canResume: false };
  }
  if (lower.includes('server') || lower.includes('503') || lower.includes('502') || lower.includes('overloaded') || lower.includes('unavailable')) {
    return { code: 'server-error', message, canRetry: true, canResume: true };
  }

  return { code: 'unknown', message, canRetry: true, canResume: false };
}

// ── Persist Helper ───────────────────────────────────────────

function persistToMMKV(state: DownloadState): void {
  const payload = {
    status: state.phase === 'error' ? 'error' : state.phase === 'ready' ? 'ready' : state.phase === 'downloading' ? 'downloading' : 'not-downloaded',
    bytesWritten: state.bytesWritten,
    totalBytes: state.totalBytes,
    fraction: state.fraction,
    lastGoodOffset: state.resumedFromBytes > 0 ? state.resumedFromBytes : state.bytesWritten,
    lastUpdated: state.lastUpdatedAt,
    errorMessage: state.error?.message,
  };

  const key = state.activeBackend === 'llama-rn' ? 'ai-model-download-state-llama-rn'
    : state.activeBackend === 'qwen' ? DOWNLOAD_STATE_KEY_QWEN
    : DOWNLOAD_STATE_KEY_GEMMA;
  storageUtils.set(key, payload);
}

// ── Initial State ─────────────────────────────────────────────

const initialDownloadState: DownloadState = {
  activeBackend: null,
  phase: 'idle',
  bytesWritten: 0,
  totalBytes: 0,
  fraction: 0,
  bytesPerSecond: 0,
  estimatedSecondsRemaining: null,
  resumedFromBytes: 0,
  error: null,
  lastUpdatedAt: new Date().toISOString(),
};

// ── Store ─────────────────────────────────────────────────────

type DownloadStore = DownloadState & DownloadActions;

export const useDownloadStore = create<DownloadStore>((set, get) => ({
  ...initialDownloadState,

  setPhase: (phase: DownloadPhase) => {
    const state = get();
    set({
      phase,
      error: phase === 'error' ? state.error : null,
      lastUpdatedAt: new Date().toISOString(),
    });

    // Persist on phase transitions (except idle)
    if (phase !== 'idle') {
      persistToMMKV(get());
    }

    // Reset speed buffer on major transitions
    if (phase === 'idle' || phase === 'error') {
      resetSpeedBuffer();
    }
  },

  setProgress: (bytesWritten: number, totalBytes: number, fraction: number) => {
    const { bytesPerSecond, estimatedSecondsRemaining } = computeSpeed(bytesWritten, totalBytes);

    set({
      bytesWritten,
      totalBytes,
      fraction,
      bytesPerSecond,
      estimatedSecondsRemaining,
      lastUpdatedAt: new Date().toISOString(),
    });

    // Throttle MMKV persistence: every 5 seconds
    const state = get();
    const lastPersistTime = state.lastUpdatedAt ? new Date(state.lastUpdatedAt).getTime() : 0;
    const now = Date.now();
    if (now - lastPersistTime >= 5000) {
      persistToMMKV(state);
    }
  },

  setError: (error: DownloadError) => {
    set({
      phase: 'error',
      error,
      lastUpdatedAt: new Date().toISOString(),
    });
    persistToMMKV(get());
    resetSpeedBuffer();
  },

  reset: () => {
    resetSpeedBuffer();
    set({ ...initialDownloadState, lastUpdatedAt: new Date().toISOString() });
    // Don't clear MMKV here — let the service functions handle deletion on success
  },

  hydrateFromMMKV: () => {
    const state = get();
    const qwenStored = storageUtils.get<{ status: string; bytesWritten: number; totalBytes: number; fraction: number; lastGoodOffset: number; lastUpdated: string; errorMessage?: string }>(DOWNLOAD_STATE_KEY_QWEN);
    const gemmaStored = storageUtils.get<{ status: string; bytesWritten: number; totalBytes: number; fraction: number; lastGoodOffset: number; lastUpdated: string; errorMessage?: string }>(DOWNLOAD_STATE_KEY_GEMMA);

    // Prefer Qwen state (more common on iOS), fall back to Gemma
    const stored = qwenStored ?? gemmaStored;
    if (!stored) return;

    const backend: 'qwen' | 'gemma' | null = qwenStored ? 'qwen' : gemmaStored ? 'gemma' : null;
    if (!backend) return;

    const phaseMap: Record<string, DownloadPhase> = {
      'downloading': 'downloading',
      'ready': 'ready',
      'error': 'error',
    };

    const phase = phaseMap[stored.status] ?? 'idle';
    if (phase === 'idle' || phase === 'ready' || phase === 'error' && !stored.errorMessage) return;

    set({
      activeBackend: backend,
      phase,
      bytesWritten: stored.bytesWritten ?? 0,
      totalBytes: stored.totalBytes ?? 0,
      fraction: stored.fraction ?? 0,
      resumedFromBytes: stored.lastGoodOffset ?? 0,
      error: stored.status === 'error' && stored.errorMessage
        ? classifyError(new Error(stored.errorMessage), backend)
        : null,
      lastUpdatedAt: stored.lastUpdated ?? new Date().toISOString(),
    });
  },
}));

// ── Re-export classifyError for consumers ─────────────────────
export { classifyError as _classifyError };
