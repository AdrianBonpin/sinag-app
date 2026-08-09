/**
 * AI Service Types
 *
 * Defines types for the AI service layer. Simplified for single-model
 * architecture using expo-ai-kit.
 */

import type { CloudAIConfig } from '../../types/settings';

/**
 * Supported AI providers that can deliver Bible explanations and answers.
 */
export type AIProvider = 'on-device' | 'cloud';

/**
 * A single message in an AI conversation, used for building prompts.
 */
export interface AIMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  /** Tool call requests from the model (OpenAI-compatible format) */
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string; // JSON string
    };
  }>;
  /** ID linking a tool result back to its request */
  tool_call_id?: string;
}

/**
 * A request to send to an AI provider.
 */
export interface AIRequest {
  messages: AIMessage[];
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
  onChunk?: (text: string) => void;
  signal?: AbortSignal;
}

/**
 * A response from an AI provider.
 */
export interface AIResponse {
  text: string;
  provider: AIProvider;
  model?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

/**
 * Status of the on-device model lifecycle.
 * Aligned with expo-ai-kit's DownloadableModelStatus plus error state.
 */
export type OnDeviceModelStatus =
  | 'not-downloaded'
  | 'downloading'
  | 'loading'
  | 'ready'
  | 'error';

/**
 * Download progress state persisted to MMKV for crash recovery.
 */
export interface DownloadProgressState {
  status: OnDeviceModelStatus;
  fraction: number;
  lastUpdated: string; // ISO 8601 timestamp
}

/**
 * Preset configurations for well-known AI cloud providers.
 */
export const PROVIDER_PRESETS: Record<string, Omit<CloudAIConfig, 'apiKey'>> = {
  openai: {
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  ollama: {
    provider: 'ollama',
    baseUrl: 'http://localhost:11434',
    model: 'llama3.2',
  },
  custom: {
    provider: 'custom',
    baseUrl: '',
    model: '',
  },
} as const;

// ── On-Device Backend Detection ───────────────────────────────

/**
 * Supported on-device inference backends.
 * Determined at runtime by `detectOnDeviceBackend()`.
 */
export type OnDeviceBackend =
  | { type: 'apple-fm' }           // iOS 26+ — Apple Foundation Models, no download
  | { type: 'expo-ai-kit-gemma' }  // Android — Gemma 4 E2B via expo-ai-kit, needs download
  | { type: 'llama-rn' }           // iOS < 26 — GGUF models via llama.rn, needs download
  | { type: 'none' };              // Unsupported — use Cloud AI

// ── (QwenDownloadState removed — replaced by llama.rn download store)