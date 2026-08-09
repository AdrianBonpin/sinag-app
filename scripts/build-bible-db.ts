/**
 * Build script: Converts Bible JSON data sources into SQLite databases
 * 
 * Sources:
 * - KJV: https://github.com/aruljohn/Bible-kjv (individual book JSON files)
 * - WEB: https://github.com/wolberius-dev/bible-json (individual book JSON files)
 * 
 * Usage: npx ts-node scripts/build-bible-db.ts
 */

import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import * as http from 'http';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---- Book metadata for all 66 books ----
const BOOKS = [
  { name: 'Genesis', abbreviation: 'Gen', testament: 'OT', category: 'Law', orderIndex: 1 },
  { name: 'Exodus', abbreviation: 'Exod', testament: 'OT', category: 'Law', orderIndex: 2 },
  { name: 'Leviticus', abbreviation: 'Lev', testament: 'OT', category: 'Law', orderIndex: 3 },
  { name: 'Numbers', abbreviation: 'Num', testament: 'OT', category: 'Law', orderIndex: 4 },
  { name: 'Deuteronomy', abbreviation: 'Deut', testament: 'OT', category: 'Law', orderIndex: 5 },
  { name: 'Joshua', abbreviation: 'Josh', testament: 'OT', category: 'History', orderIndex: 6 },
  { name: 'Judges', abbreviation: 'Judg', testament: 'OT', category: 'History', orderIndex: 7 },
  { name: 'Ruth', abbreviation: 'Ruth', testament: 'OT', category: 'History', orderIndex: 8 },
  { name: '1 Samuel', abbreviation: '1Sam', testament: 'OT', category: 'History', orderIndex: 9 },
  { name: '2 Samuel', abbreviation: '2Sam', testament: 'OT', category: 'History', orderIndex: 10 },
  { name: '1 Kings', abbreviation: '1Kgs', testament: 'OT', category: 'History', orderIndex: 11 },
  { name: '2 Kings', abbreviation: '2Kgs', testament: 'OT', category: 'History', orderIndex: 12 },
  { name: '1 Chronicles', abbreviation: '1Chr', testament: 'OT', category: 'History', orderIndex: 13 },
  { name: '2 Chronicles', abbreviation: '2Chr', testament: 'OT', category: 'History', orderIndex: 14 },
  { name: 'Ezra', abbreviation: 'Ezra', testament: 'OT', category: 'History', orderIndex: 15 },
  { name: 'Nehemiah', abbreviation: 'Neh', testament: 'OT', category: 'History', orderIndex: 16 },
  { name: 'Esther', abbreviation: 'Esth', testament: 'OT', category: 'History', orderIndex: 17 },
  { name: 'Job', abbreviation: 'Job', testament: 'OT', category: 'Wisdom', orderIndex: 18 },
  { name: 'Psalms', abbreviation: 'Ps', testament: 'OT', category: 'Wisdom', orderIndex: 19 },
  { name: 'Proverbs', abbreviation: 'Prov', testament: 'OT', category: 'Wisdom', orderIndex: 20 },
  { name: 'Ecclesiastes', abbreviation: 'Eccl', testament: 'OT', category: 'Wisdom', orderIndex: 21 },
  { name: 'Song of Solomon', abbreviation: 'Song', testament: 'OT', category: 'Wisdom', orderIndex: 22 },
  { name: 'Isaiah', abbreviation: 'Isa', testament: 'OT', category: 'Prophets', orderIndex: 23 },
  { name: 'Jeremiah', abbreviation: 'Jer', testament: 'OT', category: 'Prophets', orderIndex: 24 },
  { name: 'Lamentations', abbreviation: 'Lam', testament: 'OT', category: 'Prophets', orderIndex: 25 },
  { name: 'Ezekiel', abbreviation: 'Ezek', testament: 'OT', category: 'Prophets', orderIndex: 26 },
  { name: 'Daniel', abbreviation: 'Dan', testament: 'OT', category: 'Prophets', orderIndex: 27 },
  { name: 'Hosea', abbreviation: 'Hos', testament: 'OT', category: 'Prophets', orderIndex: 28 },
  { name: 'Joel', abbreviation: 'Joel', testament: 'OT', category: 'Prophets', orderIndex: 29 },
  { name: 'Amos', abbreviation: 'Amos', testament: 'OT', category: 'Prophets', orderIndex: 30 },
  { name: 'Obadiah', abbreviation: 'Obad', testament: 'OT', category: 'Prophets', orderIndex: 31 },
  { name: 'Jonah', abbreviation: 'Jonah', testament: 'OT', category: 'Prophets', orderIndex: 32 },
  { name: 'Micah', abbreviation: 'Mic', testament: 'OT', category: 'Prophets', orderIndex: 33 },
  { name: 'Nahum', abbreviation: 'Nah', testament: 'OT', category: 'Prophets', orderIndex: 34 },
  { name: 'Habakkuk', abbreviation: 'Hab', testament: 'OT', category: 'Prophets', orderIndex: 35 },
  { name: 'Zephaniah', abbreviation: 'Zeph', testament: 'OT', category: 'Prophets', orderIndex: 36 },
  { name: 'Haggai', abbreviation: 'Hag', testament: 'OT', category: 'Prophets', orderIndex: 37 },
  { name: 'Zechariah', abbreviation: 'Zech', testament: 'OT', category: 'Prophets', orderIndex: 38 },
  { name: 'Malachi', abbreviation: 'Mal', testament: 'OT', category: 'Prophets', orderIndex: 39 },
  { name: 'Matthew', abbreviation: 'Matt', testament: 'NT', category: 'Gospels', orderIndex: 40 },
  { name: 'Mark', abbreviation: 'Mark', testament: 'NT', category: 'Gospels', orderIndex: 41 },
  { name: 'Luke', abbreviation: 'Luke', testament: 'NT', category: 'Gospels', orderIndex: 42 },
  { name: 'John', abbreviation: 'John', testament: 'NT', category: 'Gospels', orderIndex: 43 },
  { name: 'Acts', abbreviation: 'Acts', testament: 'NT', category: 'History', orderIndex: 44 },
  { name: 'Romans', abbreviation: 'Rom', testament: 'NT', category: 'Pauline Epistles', orderIndex: 45 },
  { name: '1 Corinthians', abbreviation: '1Cor', testament: 'NT', category: 'Pauline Epistles', orderIndex: 46 },
  { name: '2 Corinthians', abbreviation: '2Cor', testament: 'NT', category: 'Pauline Epistles', orderIndex: 47 },
  { name: 'Galatians', abbreviation: 'Gal', testament: 'NT', category: 'Pauline Epistles', orderIndex: 48 },
  { name: 'Ephesians', abbreviation: 'Eph', testament: 'NT', category: 'Pauline Epistles', orderIndex: 49 },
  { name: 'Philippians', abbreviation: 'Phil', testament: 'NT', category: 'Pauline Epistles', orderIndex: 50 },
  { name: 'Colossians', abbreviation: 'Col', testament: 'NT', category: 'Pauline Epistles', orderIndex: 51 },
  { name: '1 Thessalonians', abbreviation: '1Thess', testament: 'NT', category: 'Pauline Epistles', orderIndex: 52 },
  { name: '2 Thessalonians', abbreviation: '2Thess', testament: 'NT', category: 'Pauline Epistles', orderIndex: 53 },
  { name: '1 Timothy', abbreviation: '1Tim', testament: 'NT', category: 'Pauline Epistles', orderIndex: 54 },
  { name: '2 Timothy', abbreviation: '2Tim', testament: 'NT', category: 'Pauline Epistles', orderIndex: 55 },
  { name: 'Titus', abbreviation: 'Titus', testament: 'NT', category: 'Pauline Epistles', orderIndex: 56 },
  { name: 'Philemon', abbreviation: 'Phlm', testament: 'NT', category: 'Pauline Epistles', orderIndex: 57 },
  { name: 'Hebrews', abbreviation: 'Heb', testament: 'NT', category: 'General Epistles', orderIndex: 58 },
  { name: 'James', abbreviation: 'Jas', testament: 'NT', category: 'General Epistles', orderIndex: 59 },
  { name: '1 Peter', abbreviation: '1Pet', testament: 'NT', category: 'General Epistles', orderIndex: 60 },
  { name: '2 Peter', abbreviation: '2Pet', testament: 'NT', category: 'General Epistles', orderIndex: 61 },
  { name: '1 John', abbreviation: '1John', testament: 'NT', category: 'General Epistles', orderIndex: 62 },
  { name: '2 John', abbreviation: '2John', testament: 'NT', category: 'General Epistles', orderIndex: 63 },
  { name: '3 John', abbreviation: '3John', testament: 'NT', category: 'General Epistles', orderIndex: 64 },
  { name: 'Jude', abbreviation: 'Jude', testament: 'NT', category: 'General Epistles', orderIndex: 65 },
  { name: 'Revelation', abbreviation: 'Rev', testament: 'NT', category: 'Apocalypse', orderIndex: 66 },
];

// Mapping from book name to KJV repo file name
const KJV_FILE_MAP: Record<string, string> = {
  'Genesis': 'Genesis',
  'Exodus': 'Exodus',
  'Leviticus': 'Leviticus',
  'Numbers': 'Numbers',
  'Deuteronomy': 'Deuteronomy',
  'Joshua': 'Joshua',
  'Judges': 'Judges',
  'Ruth': 'Ruth',
  '1 Samuel': '1Samuel',
  '2 Samuel': '2Samuel',
  '1 Kings': '1Kings',
  '2 Kings': '2Kings',
  '1 Chronicles': '1Chronicles',
  '2 Chronicles': '2Chronicles',
  'Ezra': 'Ezra',
  'Nehemiah': 'Nehemiah',
  'Esther': 'Esther',
  'Job': 'Job',
  'Psalms': 'Psalms',
  'Proverbs': 'Proverbs',
  'Ecclesiastes': 'Ecclesiastes',
  'Song of Solomon': 'SongofSolomon',
  'Isaiah': 'Isaiah',
  'Jeremiah': 'Jeremiah',
  'Lamentations': 'Lamentations',
  'Ezekiel': 'Ezekiel',
  'Daniel': 'Daniel',
  'Hosea': 'Hosea',
  'Joel': 'Joel',
  'Amos': 'Amos',
  'Obadiah': 'Obadiah',
  'Jonah': 'Jonah',
  'Micah': 'Micah',
  'Nahum': 'Nahum',
  'Habakkuk': 'Habakkuk',
  'Zephaniah': 'Zephaniah',
  'Haggai': 'Haggai',
  'Zechariah': 'Zechariah',
  'Malachi': 'Malachi',
  'Matthew': 'Matthew',
  'Mark': 'Mark',
  'Luke': 'Luke',
  'John': 'John',
  'Acts': 'Acts',
  'Romans': 'Romans',
  '1 Corinthians': '1Corinthians',
  '2 Corinthians': '2Corinthians',
  'Galatians': 'Galatians',
  'Ephesians': 'Ephesians',
  'Philippians': 'Philippians',
  'Colossians': 'Colossians',
  '1 Thessalonians': '1Thessalonians',
  '2 Thessalonians': '2Thessalonians',
  '1 Timothy': '1Timothy',
  '2 Timothy': '2Timothy',
  'Titus': 'Titus',
  'Philemon': 'Philemon',
  'Hebrews': 'Hebrews',
  'James': 'James',
  '1 Peter': '1Peter',
  '2 Peter': '2Peter',
  '1 John': '1John',
  '2 John': '2John',
  '3 John': '3John',
  'Jude': 'Jude',
  'Revelation': 'Revelation',
};

// Mapping from book name to WEB repo (wolberius-dev) file abbreviation
const WEB_FILE_MAP: Record<string, string> = {
  'Genesis': 'GEN',
  'Exodus': 'EXO',
  'Leviticus': 'LEV',
  'Numbers': 'NUM',
  'Deuteronomy': 'DEU',
  'Joshua': 'JOS',
  'Judges': 'JDG',
  'Ruth': 'RUT',
  '1 Samuel': '1SA',
  '2 Samuel': '2SA',
  '1 Kings': '1KI',
  '2 Kings': '2KI',
  '1 Chronicles': '1CH',
  '2 Chronicles': '2CH',
  'Ezra': 'EZR',
  'Nehemiah': 'NEH',
  'Esther': 'EST',
  'Job': 'JOB',
  'Psalms': 'PSA',
  'Proverbs': 'PRO',
  'Ecclesiastes': 'ECC',
  'Song of Solomon': 'SNG',
  'Isaiah': 'ISA',
  'Jeremiah': 'JER',
  'Lamentations': 'LAM',
  'Ezekiel': 'EZK',
  'Daniel': 'DAN',
  'Hosea': 'HOS',
  'Joel': 'JOL',
  'Amos': 'AMO',
  'Obadiah': 'OBA',
  'Jonah': 'JON',
  'Micah': 'MIC',
  'Nahum': 'NAM',
  'Habakkuk': 'HAB',
  'Zephaniah': 'ZEP',
  'Haggai': 'HAG',
  'Zechariah': 'ZEC',
  'Malachi': 'MAL',
  'Matthew': 'MAT',
  'Mark': 'MRK',
  'Luke': 'LUK',
  'John': 'JHN',
  'Acts': 'ACT',
  'Romans': 'ROM',
  '1 Corinthians': '1CO',
  '2 Corinthians': '2CO',
  'Galatians': 'GAL',
  'Ephesians': 'EPH',
  'Philippians': 'PHP',
  'Colossians': 'COL',
  '1 Thessalonians': '1TH',
  '2 Thessalonians': '2TH',
  '1 Timothy': '1TI',
  '2 Timothy': '2TI',
  'Titus': 'TIT',
  'Philemon': 'PHM',
  'Hebrews': 'HEB',
  'James': 'JAS',
  '1 Peter': '1PE',
  '2 Peter': '2PE',
  '1 John': '1JN',
  '2 John': '2JN',
  '3 John': '3JN',
  'Jude': 'JUD',
  'Revelation': 'REV',
};

function downloadFile(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const requester = parsedUrl.protocol === 'https:' ? https : http;
    const doRequest = (redirectUrl: string, redirectCount = 0) => {
      if (redirectCount > 5) {
        reject(new Error(`Too many redirects for ${url}`));
        return;
      }
      const pUrl = new URL(redirectUrl);
      const req = (pUrl.protocol === 'https:' ? https : http).get(redirectUrl, { headers: { 'User-Agent': 'sinag-bible-app-builder' } }, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const newUrl = res.headers.location.startsWith('http') ? res.headers.location : new URL(res.headers.location, redirectUrl).href;
          res.resume();
          doRequest(newUrl, redirectCount + 1);
          return;
        }
        let data = '';
        res.on('data', (chunk: string | Buffer) => data += chunk);
        res.on('end', () => resolve(data));
        res.on('error', reject);
      });
      req.on('error', reject);
    };
    doRequest(url);
  });
}

interface NormalizedVerse {
  bookName: string;
  chapterNumber: number;
  verseNumber: number;
  text: string;
}

async function downloadKJV(): Promise<NormalizedVerse[]> {
  console.log('Downloading KJV Bible data...');
  const verses: NormalizedVerse[] = [];
  const baseUrl = 'https://raw.githubusercontent.com/aruljohn/Bible-kjv/master';
  
  for (const book of BOOKS) {
    const fileName = KJV_FILE_MAP[book.name];
    if (!fileName) {
      console.warn(`  Warning: No file mapping for ${book.name}`);
      continue;
    }
    
    const url = `${baseUrl}/${fileName}.json`;
    console.log(`  Downloading ${book.name}...`);
    
    try {
      const content = await downloadFile(url);
      const data = JSON.parse(content);
      
      // KJV format: { "book": "Genesis", "chapters": [{ "chapter": "1", "verses": [{ "verse": "1", "text": "..." }] }] }
      if (data.chapters && Array.isArray(data.chapters)) {
        for (const chapter of data.chapters) {
          const chapterNum = parseInt(chapter.chapter, 10);
          const verseList = chapter.verses;
          for (const verse of verseList) {
            verses.push({
              bookName: book.name,
              chapterNumber: chapterNum,
              verseNumber: parseInt(verse.verse, 10),
              text: verse.text,
            });
          }
        }
      }
    } catch (err) {
      console.error(`  Error downloading ${book.name}: ${err}`);
    }
  }
  
  return verses;
}

async function downloadWEB(): Promise<NormalizedVerse[]> {
  console.log('Downloading WEB Bible data...');
  const verses: NormalizedVerse[] = [];
  const baseUrl = 'https://raw.githubusercontent.com/wolberius-dev/bible-json/master';
  
  for (const book of BOOKS) {
    const fileAbbr = WEB_FILE_MAP[book.name];
    if (!fileAbbr) {
      console.warn(`  Warning: No file mapping for ${book.name}`);
      continue;
    }
    
    const url = `${baseUrl}/engwebu_${fileAbbr}.json`;
    console.log(`  Downloading ${book.name}...`);
    
    try {
      const content = await downloadFile(url);
      const data = JSON.parse(content);
      
      // WEB format: [{ "_b": "GEN", "_c": "1", "_v": "1", "__text": "In the beginning..." }]
      if (Array.isArray(data)) {
        for (const verse of data) {
          // Skip non-verse entries (paragraph starts, etc.)
          if (!verse._v || !verse.__text) continue;
          verses.push({
            bookName: book.name,
            chapterNumber: parseInt(verse._c, 10),
            verseNumber: parseInt(verse._v, 10),
            text: verse.__text,
          });
        }
      }
    } catch (err) {
      console.error(`  Error downloading ${book.name}: ${err}`);
    }
  }
  
  return verses;
}

function buildCombinedJson(verses: NormalizedVerse[]): Record<string, Record<string, Record<string, string>>> {
  const result: Record<string, Record<string, Record<string, string>>> = {};
  for (const verse of verses) {
    if (!result[verse.bookName]) result[verse.bookName] = {};
    if (!result[verse.bookName][String(verse.chapterNumber)]) result[verse.bookName][String(verse.chapterNumber)] = {};
    result[verse.bookName][String(verse.chapterNumber)][String(verse.verseNumber)] = verse.text;
  }
  return result;
}

function createDatabase(translation: string, verses: NormalizedVerse[]): void {
  const dbPath = path.join(__dirname, '..', 'assets', `bible-${translation.toLowerCase()}.db`);
  
  // Remove existing DB if present
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }
  
  const db = new Database(dbPath);
  
  // Enable WAL mode and other optimizations
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  
  console.log(`Creating ${translation} database at ${dbPath}...`);
  
  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      abbreviation TEXT NOT NULL,
      testament TEXT NOT NULL,
      category TEXT NOT NULL,
      order_index INTEGER NOT NULL
    );
    
    CREATE TABLE IF NOT EXISTS chapters (
      id INTEGER PRIMARY KEY,
      book_id INTEGER NOT NULL,
      chapter_number INTEGER NOT NULL,
      verse_count INTEGER NOT NULL,
      FOREIGN KEY (book_id) REFERENCES books(id)
    );
    
    CREATE TABLE IF NOT EXISTS verses (
      id INTEGER PRIMARY KEY,
      book_id INTEGER NOT NULL,
      chapter_id INTEGER NOT NULL,
      verse_number INTEGER NOT NULL,
      text TEXT NOT NULL,
      FOREIGN KEY (book_id) REFERENCES books(id),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id)
    );
    
    CREATE VIRTUAL TABLE IF NOT EXISTS verses_fts USING fts5(
      text,
      content='verses',
      content_rowid='id'
    );
  `);
  
  // Insert book metadata
  const insertBook = db.prepare(
    'INSERT INTO books (id, name, abbreviation, testament, category, order_index) VALUES (?, ?, ?, ?, ?, ?)'
  );
  
  const bookIdMap = new Map<string, number>();
  for (const book of BOOKS) {
    insertBook.run(book.orderIndex, book.name, book.abbreviation, book.testament, book.category, book.orderIndex);
    bookIdMap.set(book.name, book.orderIndex);
  }
  
  // Group verses by book and chapter
  const bookChapterVerses = new Map<string, Map<number, NormalizedVerse[]>>();
  for (const verse of verses) {
    if (!bookChapterVerses.has(verse.bookName)) {
      bookChapterVerses.set(verse.bookName, new Map());
    }
    const chapters = bookChapterVerses.get(verse.bookName)!;
    if (!chapters.has(verse.chapterNumber)) {
      chapters.set(verse.chapterNumber, []);
    }
    chapters.get(verse.chapterNumber)!.push(verse);
  }
  
  // Insert chapters and verses
  const insertChapter = db.prepare(
    'INSERT INTO chapters (id, book_id, chapter_number, verse_count) VALUES (?, ?, ?, ?)'
  );
  
  const insertVerse = db.prepare(
    'INSERT INTO verses (id, book_id, chapter_id, verse_number, text) VALUES (?, ?, ?, ?, ?)'
  );
  
  let chapterId = 1;
  let verseId = 1;
  
  const chapterInserts: { id: number; bookId: number; chapterNumber: number; verseCount: number }[] = [];
  
  for (const book of BOOKS) {
    const chapters = bookChapterVerses.get(book.name);
    if (!chapters) {
      console.warn(`  Warning: No data for ${book.name}`);
      continue;
    }
    
    const bookId = bookIdMap.get(book.name)!;
    
    // Sort chapters by number
    const sortedChapters = Array.from(chapters.entries()).sort((a, b) => a[0] - b[0]);
    
    for (const [chapterNumber, chapterVerses] of sortedChapters) {
      // Sort verses by number
      chapterVerses.sort((a, b) => a.verseNumber - b.verseNumber);
      
      const currentChapterId = chapterId++;
      const verseCount = chapterVerses.length;
      
      chapterInserts.push({
        id: currentChapterId,
        bookId,
        chapterNumber,
        verseCount,
      });
      
      insertChapter.run(currentChapterId, bookId, chapterNumber, verseCount);
      
      for (const verse of chapterVerses) {
        insertVerse.run(verseId, bookId, currentChapterId, verse.verseNumber, verse.text);
        verseId++;
      }
    }
  }
  
  // Rebuild FTS index
  console.log('Rebuilding FTS index...');
  db.exec("INSERT INTO verses_fts(verses_fts) VALUES('rebuild');");
  
  // Create indexes for faster lookups
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_verses_book_id ON verses(book_id);
    CREATE INDEX IF NOT EXISTS idx_verses_chapter_id ON verses(chapter_id);
    CREATE INDEX IF NOT EXISTS idx_chapters_book_id ON chapters(book_id);
    CREATE INDEX IF NOT EXISTS idx_books_order ON books(order_index);
    CREATE INDEX IF NOT EXISTS idx_books_testament ON books(testament);
  `);
  
  // Verify counts
  const bookCount = (db.prepare('SELECT COUNT(*) as count FROM books').get() as any).count;
  const chapterCount = (db.prepare('SELECT COUNT(*) as count FROM chapters').get() as any).count;
  const verseCount2 = (db.prepare('SELECT COUNT(*) as count FROM verses').get() as any).count;
  
  console.log(`  ${translation}: ${bookCount} books, ${chapterCount} chapters, ${verseCount2} verses`);
  
  // Test FTS search
  const testResult = db.prepare("SELECT * FROM verses_fts WHERE verses_fts MATCH ? LIMIT 3").all('beginning God');
  console.log(`  FTS test: found ${testResult.length} results for "beginning God"`);
  
  db.close();
  console.log(`  Database saved to ${dbPath}`);
}

async function main() {
  console.log('=== Bible Database Builder ===\n');
  
  const assetsDir = path.join(__dirname, '..', 'assets');
  if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
  }
  
  // --- KJV ---
  const kjvVerses = await downloadKJV();
  console.log(`  KJV: Downloaded ${kjvVerses.length} verses\n`);
  
  // Save combined JSON
  const kjvJson = buildCombinedJson(kjvVerses);
  const kjvJsonPath = path.join(assetsDir, 'bible-kjv.json');
  fs.writeFileSync(kjvJsonPath, JSON.stringify(kjvJson, null, 2));
  console.log(`  KJV JSON saved to ${kjvJsonPath}`);
  
  // Build KJV database
  createDatabase('KJV', kjvVerses);
  console.log('');
  
  // --- WEB ---
  const webVerses = await downloadWEB();
  console.log(`  WEB: Downloaded ${webVerses.length} verses\n`);
  
  // Save combined JSON
  const webJson = buildCombinedJson(webVerses);
  const webJsonPath = path.join(assetsDir, 'bible-web.json');
  fs.writeFileSync(webJsonPath, JSON.stringify(webJson, null, 2));
  console.log(`  WEB JSON saved to ${webJsonPath}`);
  
  // Build WEB database
  createDatabase('WEB', webVerses);
  console.log('');
  
  console.log('=== Build complete! ===');
}

main().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});