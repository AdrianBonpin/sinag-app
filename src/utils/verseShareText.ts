import type { BibleVerse } from '@/src/types/bible';
import { useSettingsStore } from '@/src/stores/settingsStore';

/**
 * Format a verse as shareable text.
 * Format: "verse text" — BookName ChapterNumber:VerseNumber (Translation)
 */
export function buildVerseShareText(
  verse: BibleVerse,
  bookName: string,
  chapterNumber: number,
  translation?: string
): string {
  const ref = `${bookName} ${chapterNumber}:${verse.verseNumber}`;
  const trans = translation ? ` (${translation})` : '';
  return `"${verse.text}" — ${ref}${trans}`;
}

/**
 * Get the current translation label for share text.
 */
export function getCurrentTranslationLabel(): string {
  return useSettingsStore.getState().translation;
}