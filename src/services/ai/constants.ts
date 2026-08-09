/**
 * AI Constants
 *
 * Single source of truth for model configuration and AI-related constants.
 * Three-tier backend: Apple FM (built-in), llama.rn GGUF (downloadable), Cloud AI (fallback).
 */

// ── expo-ai-kit Model IDs ─────────────────────────────────────

/** expo-ai-kit model ID for Gemma 4 E2B IT (Android) */
export const ANDROID_MODEL_ID = 'gemma-e2b' as const;

/** expo-ai-kit model ID for Apple Foundation Models (iOS 26+) */
export const IOS_MODEL_ID = 'apple-fm' as const;

// ── llama.rn GGUF Models ───────────────────────────────────────

/** Default model: Qwen3.5 0.8B Q4_K_M from unsloth */
export const LLAMA_RN_DEFAULT_MODEL_ID = 'qwen3.5-0.8b' as const;

/** Display name for default model */
export const LLAMA_RN_DEFAULT_DISPLAY_NAME = 'Qwen3.5 0.8B' as const;

/** HuggingFace download URL for default model (Q4_K_M quantization) */
export const LLAMA_RN_DEFAULT_DOWNLOAD_URL =
  'https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf' as const;

/** Expected file size (~500 MB for Q4_K_M) */
export const LLAMA_RN_DEFAULT_SIZE_BYTES = 524_288_000 as const;

/** Display size */
export const LLAMA_RN_DEFAULT_SIZE_DISPLAY = '~500 MB' as const;

/** Minimum free disk space (1.3x model size) */
export const LLAMA_RN_DEFAULT_MIN_DISK_SPACE = LLAMA_RN_DEFAULT_SIZE_BYTES * 1.3;

// ── Gemma 4 E2B Upgrade Model ──────────────────────────────────

/** Optional upgrade model ID */
export const LLAMA_RN_GEMMA_MODEL_ID = 'gemma-4-e2b' as const;

/** Display name for upgrade model */
export const LLAMA_RN_GEMMA_DISPLAY_NAME = 'Gemma 4 E2B' as const;

/** Approximate size */
export const LLAMA_RN_GEMMA_SIZE_BYTES = 2_400_000_000 as const;

/** Display size */
export const LLAMA_RN_GEMMA_SIZE_DISPLAY = '~2.4 GB' as const;

/** Minimum free disk space */
export const LLAMA_RN_GEMMA_MIN_DISK_SPACE = LLAMA_RN_GEMMA_SIZE_BYTES * 1.3;

// ── Shared llama.rn Constants ───────────────────────────────────

/**
 * Default context window for GGUF models.
 * Dynamic sizing in llamaRnService chooses between 1024, 2048, or 4096
 * based on device memory. This constant is the default/reference value.
 * Qwen3.5 natively supports 262,144 tokens.
 */
export const LLAMA_RN_CONTEXT_WINDOW = 4_096 as const;

/** Local filename for the downloaded GGUF */
export function getLlamaRnFilename(modelId: string): string {
  return `${modelId}.gguf`;
}

// ── Legacy (kept for expo-ai-kit / Apple FM) ───────────────────

/** Display name for the on-device model */
export const MODEL_DISPLAY_NAME = 'Gemma 4 E2B' as const;

/** Approximate model size in bytes (for display before download) */
export const MODEL_SIZE_BYTES = 2_764_000_000 as const;

/** Approximate model size for display */
export const MODEL_SIZE_DISPLAY = '~2.5 GB' as const;

/** Minimum free disk space required for download (1.5x model size) */
export const MIN_DISK_SPACE_BYTES = MODEL_SIZE_BYTES * 1.5;

/** MMKV key for persisted download progress state */
export const DOWNLOAD_STATE_KEY = 'ai-model-download-state' as const;

/** MMKV key for llama.rn download state */
export const LLAMA_RN_DOWNLOAD_STATE_KEY = 'ai-model-download-state-llama-rn' as const;

/** Model unload timeout in minutes */
export const DEFAULT_AUTO_UNLOAD_MINUTES = 2 as const;

/** Maximum inference retries on failure */
export const MAX_INFERENCE_RETRIES = 2 as const;
