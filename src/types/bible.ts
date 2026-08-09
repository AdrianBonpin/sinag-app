export interface BibleBook {
  id: number;
  name: string;
  abbreviation: string;
  testament: 'OT' | 'NT';
  category: string;
  orderIndex: number;
  chapterCount?: number;
}

export interface BibleChapter {
  id: number;
  bookId: number;
  chapterNumber: number;
  verseCount: number;
}

export interface BibleVerse {
  id: number;
  bookId: number;
  chapterId: number;
  verseNumber: number;
  text: string;
}

export type TranslationId = string;

export interface TranslationEntry {
  id: string;
  name: string;
  fullName: string;
  language: string;
  year: number;
  source: 'bundled' | 'remote';
  fileSize?: number;
  checksum?: string;
  downloadUrl?: string;
  minAppVersion?: string;
}

export interface TranslationState {
  id: string;
  downloaded: boolean;
  downloadPath?: string;
  downloadProgress?: number;
  downloadError?: string;
}

/** @deprecated Use TranslationEntry[] from translationStore instead */
export type TranslationInfo = TranslationEntry;

// Kept for backward compatibility during migration; will be removed later
export const TRANSLATIONS: TranslationEntry[] = [
  {
    id: 'WEB',
    name: 'WEB',
    fullName: 'World English Bible',
    language: 'en',
    year: 2000,
    source: 'bundled',
  },
  {
    id: 'KJV',
    name: 'KJV',
    fullName: 'King James Version',
    language: 'en',
    year: 1611,
    source: 'bundled',
  },
];

export interface SearchResult {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
  highlightedText: string;
  matchScore: number;
}