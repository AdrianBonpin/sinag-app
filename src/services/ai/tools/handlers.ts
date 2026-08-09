import type { ToolHandler } from './types';
import { registerTool } from './registry';

// ── get_verse ──────────────────────────────────────────────
const getVerseHandler: ToolHandler = {
  definition: {
    name: 'get_verse',
    description: 'Retrieve the text of a specific Bible verse',
    parameters: {
      type: 'object',
      properties: {
        book: { type: 'string', description: 'Book name, e.g. "John"' },
        chapter: { type: 'number', description: 'Chapter number' },
        verse: { type: 'number', description: 'Verse number' },
      },
      required: ['book', 'chapter', 'verse'],
    },
    requiresNetwork: false,
  },
  execute: async (args) => {
    const { book, chapter, verse } = args as { book: string; chapter: number; verse: number };
    try {
      const { getVerseByReference } = require('../../bibleDatabase');
      const result = getVerseByReference(book, chapter, verse);
      if (!result) return `Verse not found: ${book} ${chapter}:${verse}`;
      return `${result.bookName} ${result.chapterNumber}:${result.verse.verseNumber} — ${result.verse.text}`;
    } catch {
      return `Unable to retrieve ${book} ${chapter}:${verse}.`;
    }
  },
};

// ── search_verses ──────────────────────────────────────────
const searchVersesHandler: ToolHandler = {
  definition: {
    name: 'search_verses',
    description: 'Full-text search for Bible verses matching keywords',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keywords' },
        max_results: { type: 'number', description: 'Maximum results (1-10)' },
      },
      required: ['query'],
    },
    requiresNetwork: false,
  },
  execute: async (args) => {
    const { query, max_results } = args as { query: string; max_results?: number };
    const limit = Math.min(max_results || 5, 10);
    try {
      const { searchVerses } = require('../../bibleDatabase');
      const results = searchVerses(query, limit, { prefix: true });
      if (!results || results.length === 0) return `No results found for "${query}".`;
      return results
        .map((r: any) => `${r.bookName} ${r.chapterNumber}:${r.verse.verseNumber} — ${r.verse.text}`)
        .join('\n');
    } catch {
      return `Search failed for "${query}".`;
    }
  },
};

// ── get_cross_references ──────────────────────────────────
/**
 * Find related passages by extracting key nouns from the verse and
 * doing a topic-based FTS5 search. Simulates cross-references
 * without needing a dedicated cross-reference database.
 */
const crossRefsHandler: ToolHandler = {
  definition: {
    name: 'get_cross_references',
    description: 'Find related Bible passages for a verse using topic matching',
    parameters: {
      type: 'object',
      properties: {
        book: { type: 'string', description: 'Book name, e.g. "John"' },
        chapter: { type: 'number', description: 'Chapter number' },
        verse: { type: 'number', description: 'Verse number' },
      },
      required: ['book', 'chapter', 'verse'],
    },
    requiresNetwork: false,
  },
  execute: async (args) => {
    const { book, chapter, verse } = args as { book: string; chapter: number; verse: number };
    try {
      const { getVerseByReference, searchVerses } = require('../../bibleDatabase');

      // First get the verse text
      const source = getVerseByReference(book, chapter, verse);
      if (!source) return `Verse not found: ${book} ${chapter}:${verse}.`;

      // Extract meaningful words (2+ chars, not common particles)
      const stopWords = new Set(['the', 'and', 'for', 'are', 'not', 'but', 'was', 'has', 'had', 'his', 'her', 'its', 'you', 'they', 'them', 'who', 'what', 'that', 'this', 'with', 'from', 'your', 'their', 'will', 'have', 'been', 'were', 'said', 'unto', 'shall', 'which', 'when', 'into', 'upon', 'after', 'about', 'because', 'through', 'therefore', 'behold']);
      const words = source.verse.text
        .replace(/[^a-zA-Z\s]/g, '')
        .split(/\s+/)
        .filter((w: string) => w.length >= 4 && !stopWords.has(w.toLowerCase()))
        .slice(0, 5);

      if (words.length === 0) {
        return `No cross-references found for ${book} ${chapter}:${verse}. Try searching for a topic instead.`;
      }

      // Search using key words
      const query = words.map((w: string) => `${w}*`).join(' AND ');
      const results = searchVerses(query, 5, { prefix: true });

      // Filter out the source verse itself
      const filtered = results.filter(
        (r: any) => !(r.bookName === book && r.chapterNumber === chapter && r.verse.verseNumber === verse)
      );

      if (filtered.length === 0) {
        return `No cross-references found for ${book} ${chapter}:${verse}.`;
      }

      return filtered
        .slice(0, 5)
        .map((r: any) => `**${r.bookName} ${r.chapterNumber}:${r.verse.verseNumber}** — ${r.verse.text.slice(0, 100)}...`)
        .join('\n');
    } catch {
      return `Unable to retrieve cross-references for ${book} ${chapter}:${verse}.`;
    }
  },
};

// ── get_reading_context ───────────────────────────────────
const readingContextHandler: ToolHandler = {
  definition: {
    name: 'get_reading_context',
    description: "Get the user's current Bible reading context (streak, position, verse of the hour)",
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
    requiresNetwork: false,
  },
  execute: async () => {
    try {
      const { useStreakStore } = require('../../stores/streakStore');
      const { useVerseStore } = require('../../stores/verseStore');
      const { useTranslationStore } = require('../../stores/translationStore');

      const streak = useStreakStore.getState();
      const verse = useVerseStore.getState();
      const translation = useTranslationStore.getState();

      const lines: string[] = [
        `Translation: ${translation.activeId || 'WEB'}`,
        `Current streak: ${streak.currentStreak ?? 0} days (longest: ${streak.longestStreak ?? 0})`,
      ];

      if (streak.lastReadPosition) {
        lines.push(`Last read: ${streak.lastReadPosition.bookName} ${streak.lastReadPosition.chapterNumber}`);
      }

      if (verse.verse) {
        lines.push(`Verse of the hour: ${verse.bookName} ${verse.chapterNumber}:${verse.verse.verseNumber}`);
      }

      return lines.join('\n');
    } catch {
      return 'Reading context unavailable.';
    }
  },
};

// ── search_web ─────────────────────────────────────────────
const searchWebHandler: ToolHandler = {
  definition: {
    name: 'search_web',
    description: 'Search the web for theological resources, commentaries, or historical context',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
      },
      required: ['query'],
    },
    requiresNetwork: true,
  },
  execute: async (args) => {
    const { query } = args as { query: string };
    return `Web search for "${query}" is not yet available. The app will support this in a future update.`;
  },
};

// ── Register all tools ─────────────────────────────────────
export function registerAllTools(): void {
  registerTool(getVerseHandler);
  registerTool(searchVersesHandler);
  registerTool(crossRefsHandler);
  registerTool(readingContextHandler);
  registerTool(searchWebHandler);
}