/**
 * Cloud AI Service
 *
 * Handles communication with cloud-based AI providers:
 * OpenAI, Ollama, and custom endpoints.
 *
 * All providers use the `/chat/completions` endpoint format.
 */

import type { CloudAIConfig } from '../../types/settings';
import type { AIRequest, AIResponse } from './types';

/**
 * Send an AI request to a cloud provider and return the response.
 *
 * @throws Error if the request fails or the provider is not supported
 */
export async function sendCloudAIRequest(
  request: AIRequest,
  config: CloudAIConfig,
): Promise<AIResponse> {
  switch (config.provider) {
    case 'openai':
      return sendOpenAIRequest(request, config);
    case 'ollama':
      return sendOllamaRequest(request, config);
    case 'custom':
      return sendCustomRequest(request, config);
    default:
      throw new Error(`Unsupported cloud AI provider: ${config.provider}`);
  }
}

/**
 * Test a cloud AI connection by sending a simple prompt.
 * Returns true if the connection works, throws on failure.
 */
export async function testCloudAIConnection(config: CloudAIConfig): Promise<boolean> {
  const testRequest: AIRequest = {
    messages: [
      { role: 'user', content: 'Say "connected" in one word.' },
    ],
    maxTokens: 10,
    temperature: 0,
  };

  const response = await sendCloudAIRequest(testRequest, config);
  return response.text.length > 0;
}

// ─── OpenAI ─────────────────────────────────────────────────────────────

async function sendOpenAIRequest(
  request: AIRequest,
  config: CloudAIConfig,
): Promise<AIResponse> {
  const baseUrl = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const url = `${baseUrl}/chat/completions`;
  const model = config.model || 'gpt-4o-mini';

  const body = buildChatCompletionsBody(request, model);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.apiKey}`,
  };

  return fetchAIResponse(url, headers, body, 'cloud', model, parseChatCompletionsResponse, request);
}

// ─── Ollama ─────────────────────────────────────────────────────────────

async function sendOllamaRequest(
  request: AIRequest,
  config: CloudAIConfig,
): Promise<AIResponse> {
  const baseUrl = (config.baseUrl || 'http://localhost:11434').replace(/\/$/, '');
  const url = `${baseUrl}/chat/completions`;
  const model = config.model || 'llama3.2';

  const body = buildChatCompletionsBody(request, model);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (config.apiKey) {
    headers['Authorization'] = `Bearer ${config.apiKey}`;
  }

  return fetchAIResponse(url, headers, body, 'cloud', model, parseChatCompletionsResponse, request);
}

// ─── Custom ────────────────────────────────────────────────────────────

async function sendCustomRequest(
  request: AIRequest,
  config: CloudAIConfig,
): Promise<AIResponse> {
  const baseUrl = (config.baseUrl || '').replace(/\/$/, '');
  if (!baseUrl) {
    throw new Error('Custom provider requires a base URL');
  }

  const url = `${baseUrl}/chat/completions`;
  const model = config.model || 'default';

  const body = buildChatCompletionsBody(request, model);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (config.apiKey) {
    headers['Authorization'] = `Bearer ${config.apiKey}`;
  }

  return fetchAIResponse(url, headers, body, 'cloud', model, parseChatCompletionsResponse, request);
}

// ─── Shared Helpers ─────────────────────────────────────────────────────

/**
 * Build a request body following the OpenAI chat/completions format.
 */
function buildChatCompletionsBody(
  request: AIRequest,
  model: string,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    messages: request.messages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
    max_tokens: request.maxTokens || 1024,
    stream: request.stream ?? false,
  };

  if (request.temperature !== undefined) {
    body.temperature = request.temperature;
  }

  return body;
}

/**
 * Parse a response from the OpenAI-compatible chat/completions endpoint.
 */
function parseChatCompletionsResponse(data: Record<string, unknown>): {
  text: string;
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
} {
  const choices = data.choices as { message?: { content?: string } }[] | undefined;
  const content = choices?.[0]?.message?.content || '';
  const usage = data.usage as {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  } | undefined;

  return {
    text: content,
    usage: usage
      ? {
          promptTokens: usage.prompt_tokens,
          completionTokens: usage.completion_tokens,
          totalTokens: usage.total_tokens,
        }
      : undefined,
  };
}

/**
 * Parse a single SSE chunk from a streaming response.
 */
function parseSSEChunk(line: string): string | null {
  if (!line.startsWith('data: ')) return null;
  const data = line.slice(6).trim();
  if (data === '[DONE]') return null;

  try {
    const parsed = JSON.parse(data) as Record<string, unknown>;
    const choices = parsed.choices as { delta?: { content?: string } }[] | undefined;
    return choices?.[0]?.delta?.content ?? null;
  } catch {
    return null;
  }
}

/**
 * Read a streaming response and call onChunk for each content piece.
 * Falls back to full JSON response if streaming isn't available.
 */
async function readStreamResponse(
  response: Response,
  onChunk?: (text: string) => void,
): Promise<{ text: string; usage?: AIResponse['usage'] }> {
  let fullText = '';

  // Try native streaming via response.body
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n');

      for (const line of lines) {
        const content = parseSSEChunk(line);
        if (content !== null) {
          fullText += content;
          onChunk?.(fullText);
        }
      }
    }

    return { text: fullText };
  }

  // Fallback: read full response as text and parse SSE lines
  const text = await response.text();
  const lines = text.split('\n');

  for (const line of lines) {
    const content = parseSSEChunk(line);
    if (content !== null) {
      fullText += content;
    }
  }

  // If we got nothing from SSE parsing, try JSON fallback
  if (!fullText && text.trim()) {
    try {
      const data = JSON.parse(text) as Record<string, unknown>;
      const parsed = parseChatCompletionsResponse(data);
      fullText = parsed.text;
    } catch {
      // Not valid JSON either
    }
  }

  // Simulate streaming if we have the full text but no onChunk was called during parsing
  if (fullText && onChunk) {
    const words = fullText.split(/(\s+)/);
    let current = '';
    for (let i = 0; i < words.length; i++) {
      current += words[i];
      onChunk(current);
      // Small delay to simulate typing - use setTimeout for non-blocking
      if (i < words.length - 1) {
        await new Promise((r) => setTimeout(r, 15));
      }
    }
  }

  return { text: fullText };
}

/**
 * Generic fetch helper that sends the request and delegates parsing
 * to the provided parser function.
 */
async function fetchAIResponse(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  provider: 'cloud',
  model: string,
  parser: (data: Record<string, unknown>) => { text: string; usage?: AIResponse['usage'] },
  request: AIRequest,
): Promise<AIResponse> {
  const isStreaming = request.stream ?? false;

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: request.signal,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');
    throw new Error(
      `AI request failed (${response.status}): ${errorText}`,
    );
  }

  if (isStreaming) {
    const result = await readStreamResponse(response, request.onChunk);
    return {
      text: result.text,
      provider,
      model,
      usage: result.usage,
    };
  }

  const data = (await response.json()) as Record<string, unknown>;
  const parsed = parser(data);

  return {
    text: parsed.text,
    provider,
    model,
    usage: parsed.usage,
  };
}
