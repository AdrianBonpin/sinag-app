/**
 * Verse Store
 *
 * Manages the currently displayed verse with hourly rotation
 * and emotion-tag filtering. Replaces the old dailyVerseStore.
 *
 * Key changes from dailyVerseStore:
 * - Rotation is now hourly (hourKey = YYYY-MM-DD-HH) instead of daily
 * - activeTag lets users filter by emotion category
 * - Persistence keys are prefixed with 'hourly-verse-'
 * - Old 'daily-verse-*' keys are migrated on first load
 */

import { create } from 'zustand';
import type { BibleVerse } from '@/src/types/bible';
import type { VerseTagId } from '@/src/types/verseTag';
import { storageUtils } from '@/src/services/storage';

// ── Persistence keys ────────────────────────────────────────

const VERSE_KEY = 'hourly-verse';
const VERSE_BOOK_KEY = 'hourly-verse-book-name';
const VERSE_CHAPTER_KEY = 'hourly-verse-chapter';
const VERSE_HOUR_KEY = 'hourly-verse-hour-key';
const VERSE_TAG_KEY = 'hourly-verse-tag';

// Old keys for migration
const OLD_VERSE_KEY = 'daily-verse';
const OLD_VERSE_BOOK_KEY = 'daily-verse-book-name';
const OLD_VERSE_CHAPTER_KEY = 'daily-verse-chapter';
const OLD_VERSE_DATE_KEY = 'daily-verse-date';

// ── State ───────────────────────────────────────────────────

interface VerseState {
  verse: BibleVerse | null;
  bookName: string;
  chapterNumber: number;
  hourKey: string;
  activeTag: VerseTagId;
}

interface VerseActions {
  setVerse: (verse: BibleVerse, bookName: string, chapterNumber: number) => void;
  setActiveTag: (tag: VerseTagId) => void;
  loadVerse: () => void;
  needsRefresh: () => boolean;
}

type VerseStore = VerseState & VerseActions;

// ── Helpers ─────────────────────────────────────────────────

function getCurrentHourKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hour = String(now.getHours()).padStart(2, '0');
  return `${year}-${month}-${day}-${hour}`;
}

/**
 * Migrate old daily-verse keys to hourly-verse keys.
 * Runs once on first load after upgrade.
 */
function migrateOldKeys(): void {
  const oldVerse = storageUtils.get<BibleVerse>(OLD_VERSE_KEY);
  if (oldVerse) {
    storageUtils.set(VERSE_KEY, oldVerse);
    storageUtils.delete(OLD_VERSE_KEY);
  }

  const oldBookName = storageUtils.get<string>(OLD_VERSE_BOOK_KEY);
  if (oldBookName) {
    storageUtils.set(VERSE_BOOK_KEY, oldBookName);
    storageUtils.delete(OLD_VERSE_BOOK_KEY);
  }

  const oldChapter = storageUtils.get<number>(OLD_VERSE_CHAPTER_KEY);
  if (oldChapter !== null) {
    storageUtils.set(VERSE_CHAPTER_KEY, oldChapter);
    storageUtils.delete(OLD_VERSE_CHAPTER_KEY);
  }

  // Convert old date key (YYYY-MM-DD) to hour key format by appending "-00"
  const oldDate = storageUtils.get<string>(OLD_VERSE_DATE_KEY);
  if (oldDate) {
    storageUtils.set(VERSE_HOUR_KEY, `${oldDate}-00`);
    storageUtils.delete(OLD_VERSE_DATE_KEY);
  }
}

// ── Store ────────────────────────────────────────────────────

export const useVerseStore = create<VerseStore>((set, get) => ({
  verse: null,
  bookName: '',
  chapterNumber: 0,
  hourKey: '',
  activeTag: 'all',

  setVerse: (verse: BibleVerse, bookName: string, chapterNumber: number) => {
    const hourKey = getCurrentHourKey();
    set({ verse, bookName, chapterNumber, hourKey });
    storageUtils.set(VERSE_KEY, verse);
    storageUtils.set(VERSE_BOOK_KEY, bookName);
    storageUtils.set(VERSE_CHAPTER_KEY, chapterNumber);
    storageUtils.set(VERSE_HOUR_KEY, hourKey);
  },

  setActiveTag: (tag: VerseTagId) => {
    set({ activeTag: tag });
    storageUtils.set(VERSE_TAG_KEY, tag);
  },

  loadVerse: () => {
    // Run migration from old keys (idempotent — does nothing if old keys are absent)
    migrateOldKeys();

    const verse = storageUtils.get<BibleVerse>(VERSE_KEY);
    const bookName = storageUtils.get<string>(VERSE_BOOK_KEY) ?? '';
    const chapterNumber = storageUtils.get<number>(VERSE_CHAPTER_KEY) ?? 0;
    const hourKey = storageUtils.get<string>(VERSE_HOUR_KEY) ?? '';
    const activeTag = storageUtils.get<VerseTagId>(VERSE_TAG_KEY) ?? 'all';
    set({
      verse: verse ?? null,
      bookName,
      chapterNumber,
      hourKey,
      activeTag: activeTag as VerseTagId,
    });
  },

  needsRefresh: () => {
    const storedHourKey = get().hourKey || storageUtils.get<string>(VERSE_HOUR_KEY);
    return storedHourKey !== getCurrentHourKey();
  },
}));