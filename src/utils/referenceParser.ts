/**
 * Reference Parser Utility
 *
 * Parses and formats Bible references like "John 3:16" or "Genesis 1:1-3".
 * Supports common book abbreviations through BOOK_ALIASES.
 */

export interface ParsedReference {
  book: string;
  chapter: number;
  verse?: number;
  endVerse?: number;
}

/**
 * Mapping of common Bible book abbreviations to full book names.
 * Keys are lowercase for case-insensitive lookup.
 */
export const BOOK_ALIASES: Record<string, string> = {
  // Old Testament
  gen: 'Genesis',
  ex: 'Exodus',
  exod: 'Exodus',
  lev: 'Leviticus',
  levit: 'Leviticus',
  num: 'Numbers',
  deut: 'Deuteronomy',
  josh: 'Joshua',
  judg: 'Judges',
  ruth: 'Ruth',
  '1sam': '1 Samuel',
  '2sam': '2 Samuel',
  '1kgs': '1 Kings',
  '2kgs': '2 Kings',
  '1ki': '1 Kings',
  '2ki': '2 Kings',
  '1chron': '1 Chronicles',
  '2chron': '2 Chronicles',
  '1chr': '1 Chronicles',
  '2chr': '2 Chronicles',
  ezra: 'Ezra',
  neh: 'Nehemiah',
  esth: 'Esther',
  ps: 'Psalms',
  psa: 'Psalms',
  psalm: 'Psalms',
  prov: 'Proverbs',
  pr: 'Proverbs',
  eccl: 'Ecclesiastes',
  song: 'Song of Solomon',
  isa: 'Isaiah',
  jer: 'Jeremiah',
  lam: 'Lamentations',
  ezek: 'Ezekiel',
  dan: 'Daniel',
  hos: 'Hosea',
  joel: 'Joel',
  amos: 'Amos',
  obad: 'Obadiah',
  jonah: 'Jonah',
  mic: 'Micah',
  nah: 'Nahum',
  hab: 'Habakkuk',
  zeph: 'Zephaniah',
  hag: 'Haggai',
  zech: 'Zechariah',
  mal: 'Malachi',

  // New Testament
  mt: 'Matthew',
  matt: 'Matthew',
  mk: 'Mark',
  mark: 'Mark',
  lk: 'Luke',
  luke: 'Luke',
  jn: 'John',
  john: 'John',
  acts: 'Acts',
  rom: 'Romans',
  '1cor': '1 Corinthians',
  '2cor': '2 Corinthians',
  gal: 'Galatians',
  eph: 'Ephesians',
  phil: 'Philippians',
  col: 'Colossians',
  '1thess': '1 Thessalonians',
  '2thess': '2 Thessalonians',
  '1tim': '1 Timothy',
  '2tim': '2 Timothy',
  tit: 'Titus',
  phlm: 'Philemon',
  heb: 'Hebrews',
  jas: 'James',
  '1pet': '1 Peter',
  '2pet': '2 Peter',
  '1john': '1 John',
  '2john': '2 John',
  '3john': '3 John',
  jude: 'Jude',
  rev: 'Revelation',
};

// Regex pattern for parsing Bible references:
// Group 1: Book name (e.g., "John", "1 Corinthians")
// Group 2: Chapter number
// Group 3: Verse number (optional)
// Group 4: End verse (optional, e.g., "3" in "1:1-3")
const REFERENCE_PATTERN = /^(.+?)\s+(\d+)(?::(\d+)(?:-(\d+))?)?$/;

/**
 * Resolve a raw book name string to its full canonical name.
 * Attempts exact match first, then alias lookup (case-insensitive).
 */
function resolveBookName(rawBook: string): string {
  const trimmed = rawBook.trim();

  // Check for exact match first (the database stores full names like "Genesis")
  // Also check case-insensitive match against known names
  const canonicalNames = new Set(Object.values(BOOK_ALIASES));
  for (const name of canonicalNames) {
    if (name.toLowerCase() === trimmed.toLowerCase()) {
      return name;
    }
  }

  // Then check aliases
  const alias = BOOK_ALIASES[trimmed.toLowerCase()];
  if (alias) {
    return alias;
  }

  // Return as-is if no match found (let downstream handle it)
  return trimmed;
}

/**
 * Parse a Bible reference string into a structured ParsedReference.
 *
 * @param input - A string like "John 3:16", "Genesis 1:1-3", or "Psalms 23"
 * @returns ParsedReference or null if the input doesn't match a reference pattern
 *
 * @example
 * parseReference("John 3:16")    // { book: "John", chapter: 3, verse: 16 }
 * parseReference("Genesis 1:1-3") // { book: "Genesis", chapter: 1, verse: 1, endVerse: 3 }
 * parseReference("Ps 23")        // { book: "Psalms", chapter: 23 }
 * parseReference("random text")   // null
 */
export function parseReference(input: string): ParsedReference | null {
  const trimmed = input.trim();
  const match = trimmed.match(REFERENCE_PATTERN);

  if (!match) {
    return null;
  }

  const rawBook = match[1];
  const chapter = parseInt(match[2], 10);
  const verse = match[3] ? parseInt(match[3], 10) : undefined;
  const endVerse = match[4] ? parseInt(match[4], 10) : undefined;

  if (isNaN(chapter)) {
    return null;
  }

  const book = resolveBookName(rawBook);

  return {
    book,
    chapter,
    verse,
    endVerse: endVerse && verse ? endVerse : undefined,
  };
}

/**
 * Format a Bible reference into a canonical string representation.
 *
 * @param bookName - The full book name (e.g., "John")
 * @param chapter - The chapter number
 * @param verse - Optional verse number
 * @returns Formatted reference string
 *
 * @example
 * formatReference("John", 3, 16)    // "John 3:16"
 * formatReference("Genesis", 1)      // "Genesis 1"
 * formatReference("Psalms", 23, 1)   // "Psalms 23:1"
 */
export function formatReference(bookName: string, chapter: number, verse?: number): string {
  if (verse !== undefined) {
    return `${bookName} ${chapter}:${verse}`;
  }
  return `${bookName} ${chapter}`;
}