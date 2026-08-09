/**
 * Verse Tag Service
 *
 * Loads the bundled verse-tags.json mapping at app startup,
 * caches it in memory, and provides tag-based verse filtering.
 *
 * This service is read-only at runtime — tags are assigned
 * at build time via the JSON file.
 */

import type { VerseTagId, VerseTagMapping, TaggedVerseRef } from '@/src/types/verseTag';

// ── In-memory cache ────────────────────────────────────────

let cachedMapping: VerseTagMapping | null = null;

// Parsed refs indexed by tag for O(1) lookup
let refsByTag: Map<Exclude<VerseTagId, 'all'>, TaggedVerseRef[]> = new Map();

// ── Loading ──────────────────────────────────────────────

/**
 * Load the verse-tags.json mapping from the bundle.
 * Uses Metro require() since the file is JSON and bundled as an asset.
 * Should be called once at app startup.
 */
export function loadVerseTags(): void {
  if (cachedMapping) return; // already loaded

  try {
    const raw = require('../../assets/verse-tags.json') as VerseTagMapping;
    cachedMapping = raw;
    buildTagIndex();
  } catch (err) {
    console.error('Failed to load verse-tags.json:', err);
    // Graceful degradation: cachedMapping stays null,
    // all tag functions will fall back to 'all'.
  }
}

/**
 * Build an in-memory index from tag → array of TaggedVerseRef
 * for fast filtering without scanning all entries.
 */
function buildTagIndex(): void {
  if (!cachedMapping) return;
  refsByTag = new Map();

  for (const [key, tags] of Object.entries(cachedMapping.entries)) {
    const [bookName, chapterStr, verseStr] = key.split('|');
    const chapterNumber = parseInt(chapterStr, 10);
    const verseNumber = parseInt(verseStr, 10);

    const ref: TaggedVerseRef = {
      bookName,
      chapterNumber,
      verseNumber,
      tags: tags as Exclude<VerseTagId, 'all'>[],
    };

    for (const tag of tags) {
      const validTag = tag as Exclude<VerseTagId, 'all'>;
      const existing = refsByTag.get(validTag) ?? [];
      existing.push(ref);
      refsByTag.set(validTag, existing);
    }
  }
}

// ── Public API ───────────────────────────────────────────

/**
 * Check if tag data is available.
 * If this returns false, the app should fall back to 'all' mode.
 */
export function isTagDataAvailable(): boolean {
  return cachedMapping !== null;
}

/**
 * Get all available verse references for a given tag.
 * Returns empty array if tag data isn't loaded or tag has no verses.
 */
export function getVersesForTag(tag: Exclude<VerseTagId, 'all'>): TaggedVerseRef[] {
  if (!cachedMapping) return [];
  return refsByTag.get(tag) ?? [];
}

/**
 * Get all unique tag IDs that have at least one verse mapped.
 */
export function getAvailableTags(): Exclude<VerseTagId, 'all'>[] {
  return Array.from(refsByTag.keys());
}

/**
 * Pick a random verse reference for a given tag.
 * Uses a seeded random based on the current hour key (YYYY-MM-DD-HH)
 * so the same verse is shown throughout the hour.
 *
 * Returns null if tag data isn't loaded or tag has no verses.
 */
export function getRandomVerseRefForTag(
  tag: Exclude<VerseTagId, 'all'>,
  hourKey: string
): TaggedVerseRef | null {
  const refs = getVersesForTag(tag);
  if (refs.length === 0) return null;

  // Seeded random from hourKey for deterministic selection within the hour
  const seed = hashCode(hourKey + tag);
  const index = Math.abs(seed) % refs.length;
  return refs[index];
}

/**
 * Pick a random verse reference across all tags (for 'all' mode).
 * Uses a seeded random based on the hour key.
 *
 * Returns null if tag data isn't loaded.
 */
export function getRandomVerseRefAll(hourKey: string): TaggedVerseRef | null {
  if (!cachedMapping) return null;

  const allRefs: TaggedVerseRef[] = [];
  for (const refs of refsByTag.values()) {
    allRefs.push(...refs);
  }
  // Deduplicate by key
  const seen = new Set<string>();
  const unique: TaggedVerseRef[] = [];
  for (const ref of allRefs) {
    const key = `${ref.bookName}|${ref.chapterNumber}|${ref.verseNumber}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(ref);
    }
  }

  if (unique.length === 0) return null;
  const seed = hashCode(hourKey + 'all');
  const index = Math.abs(seed) % unique.length;
  return unique[index];
}

/**
 * Get the total number of tagged verse references.
 */
export function getTaggedVerseCount(): number {
  if (!cachedMapping) return 0;
  return Object.keys(cachedMapping.entries).length;
}

// ── Helpers ──────────────────────────────────────────────

/**
 * Simple string hash for seeded random selection.
 * Produces a 32-bit integer from a string.
 */
function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return hash;
}

/**
 * Generate the current hour key in YYYY-MM-DD-HH format.
 * Used as the seed for deterministic verse selection within an hour.
 */
export function getCurrentHourKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hour = String(now.getHours()).padStart(2, '0');
  return `${year}-${month}-${day}-${hour}`;
}