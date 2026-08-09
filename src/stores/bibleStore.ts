import { create } from 'zustand';
import type { BibleBook, BibleVerse } from '../types/bible';

interface BibleState {
  books: BibleBook[];
  currentBook: BibleBook | null;
  currentChapter: number;
  currentVerses: BibleVerse[];
  isLoading: boolean;
  translation: string;
}

interface BibleActions {
  setTranslation: (translation: string) => void;
  setBooks: (books: BibleBook[]) => void;
  setCurrentBook: (book: BibleBook | null) => void;
  setCurrentChapter: (chapter: number) => void;
  setCurrentVerses: (verses: BibleVerse[]) => void;
  setLoading: (loading: boolean) => void;
}

type BibleStore = BibleState & BibleActions;

export const useBibleStore = create<BibleStore>((set) => ({
  books: [],
  currentBook: null,
  currentChapter: 1,
  currentVerses: [],
  isLoading: false,
  translation: 'KJV',

  setTranslation: (translation: string) => {
    set({ translation });
  },

  setBooks: (books: BibleBook[]) => {
    set({ books });
  },

  setCurrentBook: (book: BibleBook | null) => {
    set({ currentBook: book });
  },

  setCurrentChapter: (chapter: number) => {
    set({ currentChapter: chapter });
  },

  setCurrentVerses: (verses: BibleVerse[]) => {
    set({ currentVerses: verses });
  },

  setLoading: (loading: boolean) => {
    set({ isLoading: loading });
  },
}));