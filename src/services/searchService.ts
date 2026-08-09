/**
 * Search Service
 *
 * Provides a unified search interface for Bible content.
 * Handles both direct reference lookups (e.g., "John 3:16") and
 * full-text searches with FTS5 prefix matching.
 */

import { searchVerses, getVerseByReference } from '@/src/services/bibleDatabase';
import { parseReference } from '@/src/utils/referenceParser';
import type { SearchResult } from '@/src/types/bible';
import type { ParsedReference } from '@/src/utils/referenceParser';

export interface SearchResponse {
  results: SearchResult[];
  query: string;
  resultCount: number;
  isReference: boolean;
}

/**
 * Build a highlighted snippet from verse text based on matched terms.
 * Wraps matched terms in ** markers for emphasis.
 */
function highlightText(text: string, terms: string[]): string {
  if (terms.length === 0) return text;

  // Build a regex from all search terms (case-insensitive)
  const pattern = terms
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const regex = new RegExp(`(${pattern})`, 'gi');

  return text.replace(regex, '**$1**');
}

/**
 * Build an FTS5 prefix query from a plain text search string.
 * Each word gets a `*` suffix for prefix matching, and operators are
 * combined with AND logic.
 *
 * @example
 * buildPrefixQuery("God love")   // "God* AND love*"
 * buildPrefixQuery("forgive")    // "forgive*"
 */
function buildPrefixQuery(query: string): string {
  const words = query
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .map((word) => `${word}*`);

  return words.join(' AND ');
}

/**
 * Look up verses for a parsed reference, handling verse ranges.
 * Returns results formatted as SearchResult array.
 */
function lookupReference(ref: ParsedReference, limit: number): SearchResult[] {
  const results: SearchResult[] = [];

  if (ref.verse !== undefined) {
    // Single verse or verse range
    const endVerse = ref.endVerse ?? ref.verse;

    for (let v = ref.verse; v <= endVerse; v++) {
      if (results.length >= limit) break;

      const row = getVerseByReference(ref.book, ref.chapter, v);
      if (row) {
        results.push({
          verse: row.verse,
          bookName: row.bookName,
          chapterNumber: row.chapterNumber,
          highlightedText: row.verse.text,
          matchScore: 1.0, // Direct reference match has highest score
        });
      }
    }
  } else {
    // No verse specified — return first few verses of the chapter as context
    // Look up verse 1 (and optionally more) for the chapter
    for (let v = 1; v <= Math.min(limit, 3); v++) {
      const row = getVerseByReference(ref.book, ref.chapter, v);
      if (row) {
        results.push({
          verse: row.verse,
          bookName: row.bookName,
          chapterNumber: row.chapterNumber,
          highlightedText: row.verse.text,
          matchScore: 1.0,
        });
      }
    }
  }

  return results;
}

/**
 * Search the Bible by reference or full-text search.
 *
 * If the query looks like a Bible reference (e.g., "John 3:16", "Gen 1:1-3"),
 * it performs a direct lookup. Otherwise, it uses FTS5 with prefix matching
 * for text-based search.
 *
 * @param params - Search parameters
 * @param params.query - The search query string
 * @param params.limit - Maximum number of results to return (default 50)
 * @returns SearchResponse with results and metadata
 */
export function searchBible(params: { query: string; limit?: number }): SearchResponse {
  const { query, limit = 50 } = params;
  const trimmedQuery = query.trim();

  if (!trimmedQuery) {
    return {
      results: [],
      query: trimmedQuery,
      resultCount: 0,
      isReference: false,
    };
  }

  // Try to parse as a reference first
  const ref = parseReference(trimmedQuery);

  if (ref) {
    const results = lookupReference(ref, limit);
    return {
      results,
      query: trimmedQuery,
      resultCount: results.length,
      isReference: true,
    };
  }

  // Fall back to FTS5 text search with prefix matching
  const prefixQuery = buildPrefixQuery(trimmedQuery);
  const ftsResults = searchVerses(prefixQuery, limit, { prefix: true });

  // Extract the search terms for highlighting
  const terms = trimmedQuery.split(/\s+/).filter((w) => w.length > 0);

  const results: SearchResult[] = ftsResults.map((row, index) => ({
    verse: row.verse,
    bookName: row.bookName,
    chapterNumber: row.chapterNumber,
    highlightedText: highlightText(row.verse.text, terms),
    matchScore: 1.0 / (index + 1), // Rank by FTS5 position
  }));

  return {
    results,
    query: trimmedQuery,
    resultCount: results.length,
    isReference: false,
  };
}