export interface Bookmark {
  id: string;
  verseId: number;
  bookId: number;
  bookName: string;
  chapterNumber: number;
  verseNumber: number;
  text: string;
  reference: string;
  createdAt: string;
  note?: string;
  colorTag?: string;
  collectionId?: string;
}

export interface Collection {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface LastReadPosition {
  bookName: string;
  chapterNumber: number;
}

export interface ReadingSession {
  date: string;
  durationSeconds: number;
  versesRead: number[];
  bookId: number;
}

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastReadDate: string;
  lastReadPosition: LastReadPosition | null;
  history: Record<string, ReadingSession>;
}