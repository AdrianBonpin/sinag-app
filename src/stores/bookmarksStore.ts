import { create } from 'zustand';
import { Bookmark, Collection } from '../types/bookmark';
import { storageUtils } from '../services/storage';

const BOOKMARKS_KEY = 'bookmarks';
const COLLECTIONS_KEY = 'collections';

interface BookmarksState {
  bookmarks: Bookmark[];
  collections: Collection[];
}

interface BookmarksActions {
  addBookmark: (bookmark: Bookmark) => void;
  removeBookmark: (id: string) => void;
  addCollection: (collection: Collection) => void;
  removeCollection: (id: string) => void;
  loadBookmarks: () => void;
  updateBookmark: (id: string, updates: Partial<Pick<Bookmark, 'collectionId' | 'note' | 'colorTag'>>) => void;
  moveBookmarkToCollection: (bookmarkId: string, collectionId: string | undefined) => void;
  getBookmarksByCollection: (collectionId: string) => Bookmark[];
  isBookmarked: (verseId: number) => boolean;
}

type BookmarksStore = BookmarksState & BookmarksActions;

export const useBookmarksStore = create<BookmarksStore>((set, get) => ({
  bookmarks: [],
  collections: [],

  addBookmark: (bookmark: Bookmark) => {
    set((state) => ({ bookmarks: [...state.bookmarks, bookmark] }));
    storageUtils.set(BOOKMARKS_KEY, get().bookmarks);
  },

  removeBookmark: (id: string) => {
    set((state) => ({
      bookmarks: state.bookmarks.filter((b) => b.id !== id),
    }));
    storageUtils.set(BOOKMARKS_KEY, get().bookmarks);
  },

  addCollection: (collection: Collection) => {
    set((state) => ({ collections: [...state.collections, collection] }));
    storageUtils.set(COLLECTIONS_KEY, get().collections);
  },

  removeCollection: (id: string) => {
    set((state) => ({
      collections: state.collections.filter((c) => c.id !== id),
    }));
    storageUtils.set(COLLECTIONS_KEY, get().collections);
  },

  loadBookmarks: () => {
    const storedBookmarks = storageUtils.get<Bookmark[]>(BOOKMARKS_KEY);
    const storedCollections = storageUtils.get<Collection[]>(COLLECTIONS_KEY);
    set({
      bookmarks: storedBookmarks ?? [],
      collections: storedCollections ?? [],
    });
  },

  updateBookmark: (id: string, updates: Partial<Pick<Bookmark, 'collectionId' | 'note' | 'colorTag'>>) => {
    set((state) => ({
      bookmarks: state.bookmarks.map((b) =>
        b.id === id ? { ...b, ...updates } : b
      ),
    }));
    storageUtils.set(BOOKMARKS_KEY, get().bookmarks);
  },

  moveBookmarkToCollection: (bookmarkId: string, collectionId: string | undefined) => {
    set((state) => ({
      bookmarks: state.bookmarks.map((b) =>
        b.id === bookmarkId ? { ...b, collectionId } : b
      ),
    }));
    storageUtils.set(BOOKMARKS_KEY, get().bookmarks);
  },

  getBookmarksByCollection: (collectionId: string) => {
    return get().bookmarks.filter((b) => b.collectionId === collectionId);
  },

  isBookmarked: (verseId: number) => {
    return get().bookmarks.some((b) => b.verseId === verseId);
  },
}));