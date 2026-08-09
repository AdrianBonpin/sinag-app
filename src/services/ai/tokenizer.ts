/**
 * Tokenizer for on-device models.
 *
 * Provides encode/decode functionality for LiteRT-LM models.
 * Currently uses a simple whitespace-based tokenizer as a fallback
 * until a proper SentencePiece WASM/JS tokenizer is integrated.
 *
 * IMPORTANT: The LiteRT-LM runtime handles tokenization internally.
 * This module exists for prompt length estimation and truncation only.
 */

/**
 * Estimate the token count for a text string.
 *
 * Uses Qwen3.5 tokenizer heuristics:
 *   - English: ~2.5 chars per token (Qwen's BPE tokenizer is more efficient
 *     than the older 3.5 chars/token heuristic)
 *   - CJK characters: ~1 token each
 *   - ChatML markup tokens: estimated at ~7 per message pair overhead
 *
 * This is used for context budget management, not exact token counting.
 * The real tokenization happens inside llama.cpp/expo-ai-kit.
 */
export function estimateTokenCount(text: string): number {
  if (!text) return 0;

  let cjkCount = 0;
  let otherCount = 0;

  for (const char of text) {
    const code = char.charCodeAt(0);
    // CJK Unified Ideographs, Hiragana, Katakana, Hangul
    if (
      (code >= 0x4E00 && code <= 0x9FFF) ||
      (code >= 0x3040 && code <= 0x30FF) ||
      (code >= 0xAC00 && code <= 0xD7AF)
    ) {
      cjkCount++;
    } else {
      otherCount++;
    }
  }

  return Math.ceil(cjkCount + otherCount / 2.5);
}

/**
 * Truncate messages to fit within a token budget.
 * Keeps the first message (system) and trims from the middle.
 */
export interface TokenizableMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function truncateMessagesToTokenBudget(
  messages: TokenizableMessage[],
  maxTokens: number,
): TokenizableMessage[] {
  if (messages.length === 0) return messages;

  let totalEstimate = 0;
  for (const msg of messages) {
    totalEstimate += estimateTokenCount(msg.content);
  }

  if (totalEstimate <= maxTokens) return messages;

  // Keep first message (system prompt) and trim from the middle
  const system = messages[0];
  const rest = messages.slice(1);

  // Take from the end (most recent messages)
  let budgetRemaining = maxTokens - estimateTokenCount(system.content);
  const kept: TokenizableMessage[] = [];

  for (let i = rest.length - 1; i >= 0; i--) {
    const cost = estimateTokenCount(rest[i].content);
    if (budgetRemaining - cost < 0) break;
    budgetRemaining -= cost;
    kept.unshift(rest[i]);
  }

  return [system, ...kept];
}