/**
 * Verse Tag Types
 *
 * Closed taxonomy of emotion categories for verse filtering.
 * Each tag maps to a user-facing label and emoji for the chip selector.
 */

export type VerseTagId =
  | 'all'
  | 'hope'
  | 'comfort'
  | 'joy'
  | 'wisdom'
  | 'faith'
  | 'love'
  | 'strength'
  | 'sorrow'
  | 'praise'
  | 'redemption';

export interface VerseTag {
  id: Exclude<VerseTagId, 'all'>;
  label: string;
  emoji: string;
  description: string;
}

/**
 * The complete set of emotion tags.
 * 'all' is a special filter value meaning "no filter" — it is not
 * included in this array.
 */
export const VERSE_TAGS: VerseTag[] = [
  { id: 'hope', label: 'Hope', emoji: '🌅', description: 'Encouragement and reassurance' },
  { id: 'comfort', label: 'Peace', emoji: '🕊️', description: "God's peace and consolation" },
  { id: 'joy', label: 'Joy', emoji: '✨', description: 'Thankfulness and delight' },
  { id: 'wisdom', label: 'Wisdom', emoji: '📖', description: 'Discernment and direction' },
  { id: 'faith', label: 'Faith', emoji: '🙏', description: 'Trust and reliance on God' },
  { id: 'love', label: 'Love', emoji: '❤️', description: 'Kindness, mercy, compassion' },
  { id: 'strength', label: 'Courage', emoji: '⚔️', description: 'Endurance and perseverance' },
  { id: 'sorrow', label: 'Comfort in Sorrow', emoji: '💧', description: 'For times of grief and lament' },
  { id: 'praise', label: 'Praise', emoji: '🎶', description: 'Exalting God in worship' },
  { id: 'redemption', label: 'Grace', emoji: '🌿', description: 'Forgiveness and new beginnings' },
];

/**
 * Look up a tag by its ID. Returns undefined for invalid IDs.
 */
export function getVerseTagById(id: string): VerseTag | undefined {
  return VERSE_TAGS.find((tag) => tag.id === id);
}

/**
 * Validate that a string is a recognized VerseTagId (including 'all').
 * Returns 'all' as fallback for invalid values.
 */
export function validateTagId(id: string): VerseTagId {
  if (id === 'all') return 'all';
  const tag = VERSE_TAGS.find((t) => t.id === id);
  return tag ? (id as VerseTagId) : 'all';
}

/**
 * A single entry in the verse-tags.json mapping.
 * Key format: "BookName|ChapterNumber|VerseNumber"
 * Example: "John|3|16"
 */
export interface VerseTagMapping {
  version: number;
  entries: Record<string, VerseTagId[]>;
}

/**
 * Parsed verse reference used internally by the verse tag service.
 */
export interface TaggedVerseRef {
  bookName: string;
  chapterNumber: number;
  verseNumber: number;
  tags: Exclude<VerseTagId, 'all'>[];
}