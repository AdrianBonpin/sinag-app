/**
 * Chat Store
 *
 * Manages Aliw chat state — messages, loading, errors, and conversation
 * persistence via MMKV. Provides a sliding-window helper for sending
 * only the most relevant messages to the AI context.
 */

import { create } from 'zustand';
import * as Crypto from 'expo-crypto';

import { estimateTokenCount } from '../services/ai/tokenizer';
import { useStreakStore } from './streakStore';
import { useVerseStore } from './verseStore';
import { useTranslationStore } from './translationStore';
import type { AIMessage } from '../services/ai/types';

// ── Types ─────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string; // ISO 8601
  status?: 'sending' | 'sent' | 'error';
  /** Optional pretty-formatted text shown to the user instead of `content`.
   *  Use this to hide raw prompts and show styled action cards. */
  displayContent?: string;
  /** Optional action metadata for custom rendering. */
  action?: {
    type: 'explain' | 'verse_context';
    bookName: string;
    chapter: number;
    verse?: number;
    verseText?: string;
  };
  isStreamingResponse?: boolean;
}

export interface ChatState {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  conversationId: string;
}

export interface ChatActions {
  addMessage: (message: ChatMessage) => void;
  updateMessageContent: (id: string, content: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  resetConversation: () => void;
  loadConversation: () => void;
}

type ChatStore = ChatState & ChatActions;

// ── ID Generation ─────────────────────────────────────────

function generateId(): string {
  return Crypto.randomUUID();
}

// ── Sanitization helpers ──────────────────────────────────

/**
 * Strip control characters (U+0000–U+001F except \n, \r, \t) and null bytes.
 */
function stripControlChars(str: string): string {
  return str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

/**
 * Truncate a string to a maximum length.
 */
function truncate(str: string, max: number): string {
  return str.length > max ? str.slice(0, max) : str;
}

/**
 * Sanitize a value for inclusion in dynamic context:
 * strip control chars + null bytes, truncate to 200 chars.
 */
function sanitizeContextValue(value: string): string {
  return truncate(stripControlChars(value), 200);
}

// ── Store ─────────────────────────────────────────────────

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: [],
  isLoading: false,
  error: null,
  conversationId: generateId(),

  addMessage: (message: ChatMessage) => {
    set((state) => ({
      messages: [...state.messages, message],
    }));


  },

  updateMessageContent: (id: string, content: string) => {
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === id ? { ...m, content } : m
      ),
    }));
  },

  setLoading: (loading: boolean) => {
    set({ isLoading: loading });
  },

  setError: (error: string | null) => {
    set({ error });
  },

  resetConversation: () => {
    const newId = generateId();
    set({ messages: [], isLoading: false, error: null, conversationId: newId });
  },

  loadConversation: () => {
    // Session-only: no persistence. Messages live in memory only.
  },
}));

// ── Thinking Culling ────────────────────────────────────

/**
 * Strip all Qwen thinking tag variants from assistant message content.
 * Handles both ASCII ``/`` and fullwidth 〈think〉/〈/think〉,
 * plus freeform thinking patterns that small Qwen models emit
 * as plain text despite force_pure_content:true.
 *
 * The model may output thinking in various forms:
 *   - "\n thinking...\n response..." (structured, culled by delimiter)
 *   - "\n thinking...\n〈/think〉\n response..." (with fullwidth close)
 *   - "Thinking Process:\n1. Analyze..." (freeform, no tags)
 *   - "Let me think about this..." (freeform preamble)
 *   - Just "" or "〈think〉" at the start (malformed/no response)
 *
 * Strategy: find the last valid response delimiter and take everything after it.
 * If no delimiter found, scan for freeform thinking patterns and strip them.
 * Falls back to stripping all thinking tags if nothing else works.
 */
function cullThinking(content: string): string {
  if (!content) return content;

  // ── Phase 1: Structured tag detection ──────────────────
  // Try each known response delimiter, use the one appearing latest (deepest).
  // This handles nested/malformed tags — the LAST delimiter is closest to content.
  const delimiters = [
    ' response',       // ASCII (regular brackets, most common)
    '〈／talk〉',        // Fullwidth non-thinking marker
    '〈/talk〉',         // Half-fullwidth hybrid
    '〈／think〉\n',     // Fullwidth close think followed by newline
    '〈/think〉\n',      // Hybrid close think
    '</think>\n',     // Alternate close
  ];

  let bestIdx = -1;
  let bestLen = 0;

  for (const delim of delimiters) {
    const idx = content.lastIndexOf(delim);
    if (idx > bestIdx && idx > 10 && idx < content.length - 5) {
      bestIdx = idx;
      bestLen = delim.length;
    }
  }

  if (bestIdx > 0) {
    return content.slice(bestIdx + bestLen).trim();
  }

  // ── Phase 2: Freeform thinking preamble detection ──────
  // Small Qwen models sometimes output reasoning as plain text
  // despite force_pure_content:true. Scan for these patterns.

  const thinkingPatterns = [
    /^Thinking Process\s*:\s*$/im,
    /^\d+\.\s*Analyze\s+(the\s+)?(Request|User|Message|Input)\s*:/im,
    /^\*\s{1,4}(Role|Language|Formatting|Bible Tools|Knowledge|Crisis Care|Confidentiality|Current System State|Instruction|Response)\s*:/im,
    /^\s*(Wait,?\s*)+$/im,
    /^Let me (think|analyze|check|review|consider)\b/im,
    /^Okay[,;]?\s*(let me|I('ll|\s+will)|first)\b/im,
    /^Here('s|\s+is)\s+(my\s+)?(analysis|thinking|reasoning|breakdown)\b/im,
    /^First[,;]?\s+(let me|I('ll|\s+will)|we need to)\b/im,
  ];

  // Response start indicators
  const responseStartIndicators = [
    /^Hi!?\s/im,
    /^Hello\b/im,
    /^Hey\b/im,
    /^\*\*[^*]+\*\*/m,
    /^>/m,
    /^(The|This|That|It|In|God|Jesus|Christ|Lord)\s/im,
  ];

  const lines = content.split('\n');
  let thinkingLineCount = 0;
  let preambleEndIdx = 0;
  let foundPreamble = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();

    if (trimmed.length === 0) {
      if (thinkingLineCount > 0) continue; // empty within thinking block
      continue;
    }

    const isThinkingLine = thinkingPatterns.some((p) => p.test(trimmed));
    const isResponseLine = responseStartIndicators.some((p) => p.test(trimmed));

    if (isThinkingLine) {
      thinkingLineCount++;
      preambleEndIdx = i + 1;
      foundPreamble = true;
    } else if (thinkingLineCount >= 2 && isResponseLine) {
      break;
    } else if (thinkingLineCount >= 3 ||
               (thinkingLineCount > 0 && !isThinkingLine && !isResponseLine && trimmed.length > 20)) {
      break;
    } else {
      thinkingLineCount = 0;
      preambleEndIdx = 0;
    }
  }

  if (foundPreamble && thinkingLineCount >= 2 && preambleEndIdx > 0 && preambleEndIdx < lines.length) {
    const stripped = lines.slice(preambleEndIdx).join('\n').trim();
    if (stripped.length > 0) return stripped;
  }

  // ── Phase 3: Aggressive tag stripping fallback ─────────
  let cleaned = content
    // Strip fullwidth think/talk tags (Qwen tokenizer special tokens)
    .replace(/^\s*〈\/?\s*(think|talk|end_of_thinking|end_of_turn)\s*〉?\s*/gi, '')
    // Strip regular angle bracket think/talk/response/
    .replace(/^\s*<\/?\s*(think|response|talk|end_of_turn)\s*>\s*/gi, '')
    // Strip malformed `` (double-close) pattern from user's example
    .replace(/^\s*<\s*>\s*/g, '')
    // Strip freeform thinking header line
    .replace(/^Thinking Process\s*:\s*\n*/gim, '')
    .trim();

  return cleaned || content;
}

// ── Sliding Window for AI Context ────────────────────────

/**
 * Token budget reserved for the model's response output.
 * Must leave room for n_predict tokens in the context window.
 */
const RESPONSE_TOKEN_BUDGET = 1_024;

/**
 * Estimated ChatML formatting overhead per message:
 *   <|im_start|>role\n  (~4 tokens)
 *   <|im_end|>\n        (~3 tokens)
 * Total per message: ~7 tokens
 */
const CHATML_OVERHEAD_PER_MESSAGE = 7;
/** Overhead for system message wrapper */
const CHATML_SYSTEM_OVERHEAD = 4;

/**
 * Apply a token-aware sliding window to conversation messages.
 *
 * Strategy:
 * 1. Always preserve the first user message (intent anchor)
 * 2. Fill remaining token budget with most recent messages
 * 3. Drop middle messages when budget is exceeded
 * 4. Cull thinking content from assistant messages
 *
 * @param messages - Full conversation history from chatStore
 * @param maxContextTokens - Context window size from device detection (1024/2048/4096)
 * @param systemPromptTokens - Estimated token count of the system prompt
 */
export function getMessagesForAI(
  messages: ChatMessage[],
  maxContextTokens: number = 2_048,
  systemPromptTokens: number = 50,
): AIMessage[] {
  if (messages.length === 0) return [];

  // Calculate available budget
  const availableBudget =
    maxContextTokens -
    systemPromptTokens -
    CHATML_SYSTEM_OVERHEAD -
    RESPONSE_TOKEN_BUDGET -
    messages.length * CHATML_OVERHEAD_PER_MESSAGE;

  // Find the first user message (intent anchor)
  const firstUserIdx = messages.findIndex((m) => m.role === 'user');
  const anchor = firstUserIdx >= 0 ? messages[firstUserIdx] : null;

  // Build result from most recent to oldest, tracking token budget
  let usedTokens = 0;
  const selected: ChatMessage[] = [];

  // Process from newest to oldest
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const content = msg.role === 'assistant'
      ? cullThinking(msg.content)
      : msg.content;
    const tokenCost = estimateTokenCount(content) + CHATML_OVERHEAD_PER_MESSAGE;

    // Skip if this message would exceed budget (unless it's the anchor)
    if (usedTokens + tokenCost > availableBudget && msg.id !== anchor?.id) {
      continue;
    }

    selected.unshift(msg);
    usedTokens += tokenCost;
  }

  // Ensure anchor is always included (re-insert if it was skipped)
  if (anchor && !selected.some((m) => m.id === anchor.id)) {
    // Remove oldest non-anchor message to make room
    for (let i = 0; i < selected.length; i++) {
      if (selected[i].id !== anchor.id) {
        selected.splice(i, 1);
        break;
      }
    }
    selected.unshift(anchor);
  }

  // Map to AIMessage format, culling thinking from assistants
  return selected.map(({ role, content }) => ({
    role,
    content: role === 'assistant' ? cullThinking(content) : content,
  }));
}

// ── Dynamic Context Builder ──────────────────────────────

/**
 * Build dynamic context string by reading from other stores.
 * Compact version optimized for small on-device models.
 * Includes: translation, streak, reading position, verse context.
 *
 * @param verseContextLine — optional context from route params
 *   (e.g., "Looking at John 3:16" from the chat screen)
 */
export function buildDynamicContext(verseContextLine?: string): string {
  // Read from translationStore
  const translationState = useTranslationStore.getState();
  const translationName = sanitizeContextValue(
    translationState.activeId || 'WEB',
  );

  // Read from streakStore
  const streakState = useStreakStore.getState();
  const currentStreak = streakState.currentStreak ?? 0;

  const lastReadPosition = streakState.lastReadPosition
    ? `${sanitizeContextValue(streakState.lastReadPosition.bookName)} ${streakState.lastReadPosition.chapterNumber}`
    : null;

  // Read from verseStore
  const verseState = useVerseStore.getState();
  const verseOfTheHour = verseState.verse
    ? `${sanitizeContextValue(verseState.bookName)} ${verseState.chapterNumber}:${verseState.verse.verseNumber}`
    : null;

  // Assemble minimal context — 3-4 lines max to save token budget for small models
  const parts: string[] = [
    `Translation: ${translationName}. Streak: ${currentStreak}d.`,
  ];

  if (lastReadPosition) {
    parts.push(`Last read: ${lastReadPosition}.`);
  }

  if (verseOfTheHour) {
    parts.push(`Verse of the hour: ${verseOfTheHour}.`);
  }

  if (verseContextLine) {
    parts.push(sanitizeContextValue(verseContextLine) + '.');
  }

  return parts.join('\n');
}

/**
 * Estimate current context window usage.
 * Returns: { used: number, max: number, percent: number }
 *
 * For on-device (llama.rn): max = device-detected context (1024/2048/4096)
 * For cloud: max = 8192 (configurable later)
 */
export function getContextUsage(
  systemPrompt: string,
  maxContext: number = 8192,
): { used: number; max: number; percent: number } {
  const messages = useChatStore.getState().messages;
  const sysTokens = estimateTokenCount(systemPrompt);
  const windowed = getMessagesForAI(messages, maxContext, sysTokens);

  let used = sysTokens + CHATML_SYSTEM_OVERHEAD;
  for (const msg of windowed) {
    used += estimateTokenCount(msg.content) + CHATML_OVERHEAD_PER_MESSAGE;
  }

  return {
    used: Math.ceil(used),
    max: maxContext,
    percent: Math.min(100, Math.round((used / maxContext) * 100)),
  };
}