/**
 * Bible Database Service
 *
 * Manages SQLite database access for Bible translations.
 * Handles database initialization, copying from bundled assets,
 * and all query operations for books, chapters, verses, and search.
 */

import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { SQLiteDatabase, defaultDatabaseDirectory, openDatabaseSync } from 'expo-sqlite';
import type { BibleBook, BibleChapter, BibleVerse } from '@/src/types/bible';
import { useSettingsStore } from '@/src/stores/settingsStore';

// Database file names
const BUNDLED_DB_FILES: Record<string, string> = {
  KJV: 'bible-kjv.db',
  WEB: 'bible-web.db',
};

/**
 * Resolve the DB filename for a given translation ID.
 * Bundled translations use the static map; downloaded translations
 * use the pattern `bible-{id}.db` in the SQLite directory.
 */
function resolveDbFileName(id: string): string {
  if (BUNDLED_DB_FILES[id]) return BUNDLED_DB_FILES[id];
  return `bible-${id.toLowerCase()}.db`;
}

// Currently active database instance
let currentDb: SQLiteDatabase | null = null;
let currentTranslation: string | null = null;

/**
 * Convert a POSIX path to a file:// URI if it isn't already one.
 */
function toFileUri(path: string): string {
  if (path.startsWith('file://')) return path;
  return `file://${path}`;
}

/**
 * Initialize the Bible database for a given translation.
 * Copies the bundled DB to expo-sqlite's default directory if not already there,
 * then opens it for reading.
 *
 * NOTE: expo-sqlite's `openDatabaseSync(dbFileName)` resolves the database path
 * using `defaultDatabaseDirectory` (which is `{Documents}/SQLite/` on iOS), NOT
 * `FileSystem.documentDirectory`. If the file is copied to the wrong directory,
 * expo-sqlite will silently create an empty database and queries will fail with
 * "no such table" errors.
 */
export async function initBibleDatabase(translation: string): Promise<SQLiteDatabase> {
  const dbFileName = resolveDbFileName(translation);

  // Use expo-sqlite's default directory so openDatabaseSync can find the file.
  // defaultDatabaseDirectory is a POSIX path (no file:// prefix), e.g.
  //   iOS:    /var/mobile/.../Documents/SQLite
  //   Android: /data/user/0/com.app/files/SQLite
  const dbDir = defaultDatabaseDirectory;
  const dbPath = `${dbDir}/${dbFileName}`;
  const dbPathUri = toFileUri(dbPath);
  const dbDirUri = toFileUri(dbDir);

  // Migration: if a previous version stored the DB in FileSystem.documentDirectory
  // (without the SQLite/ subdirectory), move it to the new location so existing
  // users keep their data and we don't leave stale files behind.
  const oldDbPathUri = `${FileSystem.documentDirectory}${dbFileName}`;
  const oldDbInfo = await FileSystem.getInfoAsync(oldDbPathUri);
  if (oldDbInfo.exists) {
    // Ensure the target directory exists
    const dirInfo = await FileSystem.getInfoAsync(dbDirUri);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(dbDirUri, { intermediates: true });
    }
    await FileSystem.moveAsync({ from: oldDbPathUri, to: dbPathUri });
  }

  // Ensure the target directory exists (needed on first install)
  const dirInfo = await FileSystem.getInfoAsync(dbDirUri);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(dbDirUri, { intermediates: true });
  }

  // Check if the database already exists at the correct location
  const dbInfo = await FileSystem.getInfoAsync(dbPathUri);

  if (!dbInfo.exists) {
    const isBundled = BUNDLED_DB_FILES[translation] !== undefined;

    if (isBundled) {
      const assetModule = translation === 'KJV'
        ? require('../../assets/bible-kjv.db')
        : require('../../assets/bible-web.db');
      const asset = Asset.fromModule(assetModule);
      await asset.downloadAsync();

      if (!asset.localUri) {
        throw new Error(`Failed to download ${translation} database asset`);
      }

      await FileSystem.copyAsync({
        from: asset.localUri,
        to: dbPathUri,
      });
    } else {
      // Remote/downloaded translation: the DB file should already exist
      // at dbPathUri (placed there by the download pipeline).
      throw new Error(
        `Translation "${translation}" is not downloaded. Please download it first from Settings.`
      );
    }
  }

  // If we already have a different translation open, close it
  if (currentDb && currentTranslation !== translation) {
    currentDb.closeSync();
    currentDb = null;
  }

  // Open the database from expo-sqlite's default directory
  currentDb = openDatabaseSync(dbFileName);
  currentTranslation = translation;

  return currentDb;
}

/**
 * Try to reopen an existing database file from disk without async setup.
 * Useful after HMR refresh wipes module-level state.
 */
export function tryReopenDatabase(translation: string): SQLiteDatabase | null {
  if (currentDb && currentTranslation === translation) return currentDb;
  try {
    const db = openDatabaseSync(resolveDbFileName(translation));
    // Quick validation: check if books table exists
    const result = db.getFirstSync<{ name: string }>(
      'SELECT name FROM sqlite_master WHERE type="table" AND name="books"'
    );
    if (result) {
      currentDb = db;
      currentTranslation = translation;
      return db;
    }
    db.closeSync();
  } catch {
    // Silent fail — caller should fall back to full async init
  }
  return null;
}

/**
 * Get the current database instance.
 * If module state was reset (e.g. HMR), attempts to reopen from disk
 * using the stored translation before throwing.
 */
function getDb(): SQLiteDatabase {
  if (currentDb) {
    return currentDb;
  }

  try {
    const translation = useSettingsStore.getState().translation;
    if (translation) {
      const db = tryReopenDatabase(translation);
      if (db) return db;
    }
  } catch {
    // ignore — will throw below with a better message
  }

  throw new Error('Bible database not initialized. Please return to the home screen and try again.');
}

// ---- Row Mappers ----

interface BookRow {
  id: number;
  name: string;
  abbreviation: string;
  testament: string;
  category: string;
  order_index: number;
  chapter_count?: number;
}

function mapBookRow(row: BookRow): BibleBook {
  return {
    id: row.id,
    name: row.name,
    abbreviation: row.abbreviation,
    testament: row.testament as 'OT' | 'NT',
    category: row.category,
    orderIndex: row.order_index,
    chapterCount: row.chapter_count,
  };
}

interface ChapterRow {
  id: number;
  book_id: number;
  chapter_number: number;
  verse_count: number;
}

function mapChapterRow(row: ChapterRow): BibleChapter {
  return {
    id: row.id,
    bookId: row.book_id,
    chapterNumber: row.chapter_number,
    verseCount: row.verse_count,
  };
}

interface VerseRow {
  id: number;
  book_id: number;
  chapter_id: number;
  verse_number: number;
  text: string;
}

function mapVerseRow(row: VerseRow): BibleVerse {
  return {
    id: row.id,
    bookId: row.book_id,
    chapterId: row.chapter_id,
    verseNumber: row.verse_number,
    text: row.text,
  };
}

// ---- Query Functions ----

/**
 * Get all books ordered by order_index, with chapter counts.
 */
export function getBooks(): BibleBook[] {
  const db = getDb();
  const rows = db.getAllSync<BookRow & { chapter_count: number }>(
    `SELECT b.*, COUNT(c.id) as chapter_count 
     FROM books b 
     LEFT JOIN chapters c ON b.id = c.book_id 
     GROUP BY b.id 
     ORDER BY b.order_index`
  );
  return rows.map(mapBookRow);
}

/**
 * Get all chapters for a given book.
 */
export function getChapters(bookId: number): BibleChapter[] {
  const db = getDb();
  const rows = db.getAllSync<ChapterRow>(
    'SELECT * FROM chapters WHERE book_id = ? ORDER BY chapter_number',
    bookId
  );
  return rows.map(mapChapterRow);
}

/**
 * Get all verses for a given chapter.
 */
export function getVerses(bookId: number, chapterNumber: number): BibleVerse[] {
  const db = getDb();
  const rows = db.getAllSync<VerseRow>(
    `SELECT v.* FROM verses v 
     JOIN chapters c ON v.chapter_id = c.id 
     WHERE v.book_id = ? AND c.chapter_number = ? 
     ORDER BY v.verse_number`,
    bookId, chapterNumber
  );
  return rows.map(mapVerseRow);
}

/**
 * Get a single chapter by book and chapter number.
 */
export function getChapterByNumber(bookId: number, chapterNumber: number): BibleChapter | null {
  const db = getDb();
  const row = db.getFirstSync<ChapterRow>(
    'SELECT * FROM chapters WHERE book_id = ? AND chapter_number = ?',
    bookId, chapterNumber
  );
  return row ? mapChapterRow(row) : null;
}

/**
 * Search verses using FTS5 full-text search.
 * Returns verses with book name and chapter number for context.
 *
 * @param query - The FTS5 query string. When prefix mode is enabled,
 *   pass a query like "God* AND love*" for prefix matching.
 *   When prefix mode is disabled, the query is wrapped in quotes
 *   for exact phrase matching.
 * @param limit - Maximum number of results
 * @param options - Optional settings: { prefix: true } skips quote wrapping
 *   and colon removal so prefix operators like `*` and `AND` are preserved.
 */
export function searchVerses(
  query: string,
  limit: number = 50,
  options?: { prefix?: boolean }
): {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
}[] {
  const db = getDb();
  const isPrefix = options?.prefix ?? false;

  // Sanitize query for FTS5 - escape special characters
  let sanitizedQuery = query
    .replace(/"/g, '""')
    .replace(/'/g, '');

  // In phrase mode, colons break FTS5 syntax; in prefix mode they are
  // not expected, but strip them anyway for safety.
  if (!isPrefix) {
    sanitizedQuery = sanitizedQuery.replace(/:/g, ' ');
  }

  sanitizedQuery = sanitizedQuery.trim();

  if (!sanitizedQuery) return [];

  // In prefix mode the caller provides the full FTS5 expression
  // (e.g. "God* AND love*") — no quote wrapping needed.
  // In phrase mode we wrap in double quotes for exact matching.
  const ftsQuery = isPrefix ? sanitizedQuery : `"${sanitizedQuery}"`;
  const rows = db.getAllSync<VerseRow & { book_name: string; chapter_number: number }>(
    `SELECT v.*, b.name as book_name, c.chapter_number 
     FROM verses_fts fts 
     JOIN verses v ON v.id = fts.rowid 
     JOIN books b ON v.book_id = b.id 
     JOIN chapters c ON v.chapter_id = c.id 
     WHERE verses_fts MATCH ? 
     ORDER BY fts.rank 
     LIMIT ?`,
    ftsQuery, limit
  );

  return rows.map((row) => ({
    verse: mapVerseRow(row),
    bookName: row.book_name,
    chapterNumber: row.chapter_number,
  }));
}

/**
 * Get a random verse with book name and chapter number for context.
 */
export function getRandomVerse(): {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
} {
  const db = getDb();
  const row = db.getFirstSync<VerseRow & { book_name: string; chapter_number: number }>(
    `SELECT v.*, b.name as book_name, c.chapter_number 
     FROM verses v 
     JOIN books b ON v.book_id = b.id 
     JOIN chapters c ON v.chapter_id = c.id 
     ORDER BY RANDOM() 
     LIMIT 1`
  );

  if (!row) {
    throw new Error('No verses found in database');
  }

  return {
    verse: mapVerseRow(row),
    bookName: row.book_name,
    chapterNumber: row.chapter_number,
  };
}

/**
 * Look up a specific verse by book name, chapter, and verse number.
 */
export function getVerseByReference(
  bookName: string,
  chapter: number,
  verse: number
): { verse: BibleVerse; bookName: string; chapterNumber: number } | null {
  const db = getDb();
  const row = db.getFirstSync<VerseRow & { book_name: string; chapter_number: number }>(
    `SELECT v.*, b.name as book_name, c.chapter_number 
     FROM verses v 
     JOIN books b ON v.book_id = b.id 
     JOIN chapters c ON v.chapter_id = c.id 
     WHERE b.name = ? AND c.chapter_number = ? AND v.verse_number = ?`,
    bookName, chapter, verse
  );

  if (!row) return null;

  return {
    verse: mapVerseRow(row),
    bookName: row.book_name,
    chapterNumber: row.chapter_number,
  };
}

/**
 * Get the total number of verses in the database.
 */
export function getTotalVerses(): number {
  const db = getDb();
  const result = db.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM verses');
  return result?.count ?? 0;
}

/**
 * Close the current database connection.
 */
export function closeBibleDatabase(): void {
  if (currentDb) {
    currentDb.closeSync();
    currentDb = null;
    currentTranslation = null;
  }
}

/**
 * Delete all Bible database files from the SQLite directory.
 * Used during "Clear All Data" to remove downloaded/bundled translations.
 */
export async function deleteAllBibleDatabases(): Promise<void> {
  const sqliteDir = defaultDatabaseDirectory;
  const dirInfo = await FileSystem.getInfoAsync(sqliteDir);
  if (!dirInfo.exists) return;

  try {
    const files = await FileSystem.readDirectoryAsync(sqliteDir);
    for (const file of files) {
      if (file.endsWith('.db')) {
        const filePath = `${sqliteDir}/${file}`;
        await FileSystem.deleteAsync(filePath, { idempotent: true });
      }
    }
  } catch {
    // Best effort
  }
}