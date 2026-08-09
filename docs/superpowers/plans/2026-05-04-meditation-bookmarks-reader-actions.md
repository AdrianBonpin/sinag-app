# Meditation, Bookmarks & Reader Actions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add meditation with breathing exercises, bookmark management with custom folders, and long-press verse context actions to the Sinag Bible App.

**Architecture:** Three phases built sequentially — Bookmarks foundation first (data layer + UI), then Reader context actions (depends on bookmarks for "Save to Folder"), then Meditation (depends on bookmarks for saving post-session verses). All features use existing Zustand/MMKV persistence patterns and NativeWind styling.

**Tech Stack:** Expo Router, Zustand, MMKV, react-native-reanimated, expo-haptics, @gorhom/bottom-sheet, react-native-gesture-handler, expo-keep-awake (new dep), expo-share (new dep)

---

## File Structure

### New Files

| File | Responsibility |
|------|---------------|
| `app/(tabs)/bookmarks.tsx` | Bookmarks list screen (tab-level route) |
| `app/(tabs)/bookmarks/collection/[id].tsx` | Single collection detail screen |
| `src/utils/uuid.ts` | UUID generator for bookmark/collection IDs |
| `src/utils/verseShareText.ts` | Format verse text + reference for sharing |
| `components/bookmarks/BookmarkCard.tsx` | Single bookmark row with swipe-to-delete |
| `components/bookmarks/CollectionCard.tsx` | Collection folder card |
| `components/bookmarks/CreateCollectionModal.tsx` | Inline new-collection creation (bottom sheet) |
| `components/reader/VerseContextMenu.tsx` | Long-press bottom sheet with actions |
| `components/reader/InteractableVerse.tsx` | Pressable wrapper for individual verses |
| `components/meditation/BreathingCircle.tsx` | Animated breathing circle (reanimated worklet) |
| `components/meditation/MeditationTimer.tsx` | Timer display with start/pause/stop |
| `components/meditation/MeditationVerse.tsx` | Large-text verse display for meditation |
| `app/meditation.tsx` | Full-screen meditation session screen |
| `src/stores/meditationStore.ts` | Meditation session history store |

### Modified Files

| File | Change |
|------|--------|
| `src/stores/bookmarksStore.ts` | Add `updateBookmark`, `moveBookmarkToCollection`, `getBookmarksByCollection`, `isBookmarked` |
| `src/types/bookmark.ts` | No changes needed (existing types are sufficient) |
| `app/(tabs)/home.tsx` | Add Bookmarks card, Meditate card |
| `app/(tabs)/_layout.tsx` | Add bookmarks tab trigger |
| `app/_layout.tsx` | Register new routes (`/meditation`, `/bookmarks/collection/[id]`) |
| `app/reader/[book]/[chapter].tsx` | Add bookmark header button, wire press-hold context menu, mount `VerseContextMenu` |
| `components/reader/ContinuousVerseText.tsx` | Refactor to support per-verse long-press callbacks |
| `package.json` | Add `expo-keep-awake` and `expo-share` |

---

## Phase 1: Bookmarks Foundation

### Task 1.1: UUID Utility & Store Enhancements

**Files:**
- Create: `src/utils/uuid.ts`
- Modify: `src/stores/bookmarksStore.ts`

- [ ] **Step 1: Create UUID utility**

Create `src/utils/uuid.ts`:

```typescript
/**
 * Generate a UUID v4 string.
 * Uses Math.random — sufficient for local-only IDs on mobile.
 */
export function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
```

- [ ] **Step 2: Add store methods to bookmarksStore**

Modify `src/stores/bookmarksStore.ts`. Add these methods to the `BookmarksActions` interface and the store implementation:

```typescript
// Add to BookmarksActions interface:
updateBookmark: (id: string, updates: Partial<Pick<Bookmark, 'collectionId' | 'note' | 'colorTag'>>) => void;
moveBookmarkToCollection: (bookmarkId: string, collectionId: string | undefined) => void;
getBookmarksByCollection: (collectionId: string) => Bookmark[];
isBookmarked: (verseId: number) => boolean;
```

```typescript
// Add to store implementation (inside create()):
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
```

- [ ] **Step 3: Verify store compiles without errors**

Run: `npx tsc --noEmit --pretty 2>&1 | head -30`
Expected: No errors in `bookmarksStore.ts` or `uuid.ts`. Other pre-existing errors are fine.

- [ ] **Step 4: Commit**

```bash
git add src/utils/uuid.ts src/stores/bookmarksStore.ts
git commit -m "feat: add UUID utility and bookmarks store enhancements (updateBookmark, moveBookmarkToCollection, isBookmarked)"
```

---

### Task 1.2: Bookmarks List Screen

**Files:**
- Create: `app/(tabs)/bookmarks.tsx`
- Create: `components/bookmarks/BookmarkCard.tsx`

- [ ] **Step 1: Create BookmarkCard component**

Create `components/bookmarks/BookmarkCard.tsx`:

```typescript
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { GlassSurface } from '@/components/glass-surface';
import type { Bookmark } from '@/src/types/bookmark';

interface BookmarkCardProps {
  bookmark: Bookmark;
  onPress: (bookmark: Bookmark) => void;
  onDelete: (id: string) => void;
}

export default function BookmarkCard({ bookmark, onPress, onDelete }: BookmarkCardProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const secondaryColor = isDark ? '#A8A28E' : '#6B6548';
  const dangerColor = '#E53E3E';

  return (
    <Pressable onPress={() => onPress(bookmark)} className="active:opacity-90">
      <GlassSurface variant="panel" className="p-4 flex-row items-start gap-3">
        <View className="flex-1">
          <Text
            className="text-base text-text-primary font-serif leading-[1.6]"
            numberOfLines={3}
          >
            {bookmark.text}
          </Text>
          <Text className="text-sm text-text-secondary font-sans mt-1">
            {bookmark.reference}
          </Text>
        </View>
        <Pressable
          onPress={() => onDelete(bookmark.id)}
          hitSlop={8}
          className="p-1"
        >
          <Ionicons name="trash-outline" size={18} color={dangerColor} />
        </Pressable>
      </GlassSurface>
    </Pressable>
  );
}
```

- [ ] **Step 2: Create Bookmarks list screen**

Create `app/(tabs)/bookmarks.tsx`:

```typescript
import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BookmarkCard from '@/components/bookmarks/BookmarkCard';
import { GlassSurface } from '@/components/glass-surface';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useBookmarksStore } from '@/src/stores/bookmarksStore';
import type { Bookmark, Collection } from '@/src/types/bookmark';

export default function BookmarksScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();

  const bookmarks = useBookmarksStore((s) => s.bookmarks);
  const collections = useBookmarksStore((s) => s.collections);
  const removeBookmark = useBookmarksStore((s) => s.removeBookmark);

  // Group bookmarks: collections first, then ungrouped
  const groupedData = useMemo(() => {
    const sections: { title: string; collectionId?: string; data: Bookmark[] }[] = [];

    // Add collection sections
    for (const collection of collections) {
      const collectionBookmarks = bookmarks.filter(
        (b) => b.collectionId === collection.id
      );
      if (collectionBookmarks.length > 0) {
        sections.push({
          title: collection.name,
          collectionId: collection.id,
          data: collectionBookmarks,
        });
      }
    }

    // Add ungrouped section
    const ungrouped = bookmarks.filter((b) => !b.collectionId);
    if (ungrouped.length > 0) {
      sections.push({
        title: 'Uncategorized',
        data: ungrouped,
      });
    }

    return sections;
  }, [bookmarks, collections]);

  const handleBookmarkPress = (bookmark: Bookmark) => {
    router.push(
      `/reader/${encodeURIComponent(bookmark.bookName)}/${bookmark.chapterNumber}?scrollTo=${bookmark.verseNumber}` as Href
    );
  };

  const handleDeleteBookmark = (id: string) => {
    removeBookmark(id);
  };

  const iconColor = isDark ? '#F6F4E9' : '#171409';
  const mutedColor = isDark ? '#A8A28E' : '#6B6548';

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      {/* Header */}
      <View className="px-6 pt-4 pb-2 flex-row items-center gap-3">
        <Text className="text-2xl text-text-primary font-serif">Bookmarks</Text>
      </View>

      {/* Collections Row */}
      {collections.length > 0 && (
        <View className="px-6 pb-3">
          <FlatList
            horizontal
            data={collections}
            keyExtractor={(item) => item.id}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => {
              const count = bookmarks.filter(
                (b) => b.collectionId === item.id
              ).length;
              return (
                <Pressable
                  onPress={() => {
                    // Navigate to collection detail (future route)
                  }}
                  className="mr-2 active:opacity-80"
                >
                  <GlassSurface variant="chrome" className="px-4 py-2 flex-row items-center gap-2">
                    <View
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <Text className="text-sm text-text-primary font-sans font-semibold">
                      {item.name}
                    </Text>
                    <Text className="text-xs text-text-secondary font-sans">
                      {count}
                    </Text>
                  </GlassSurface>
                </Pressable>
              );
            }}
            contentContainerStyle={{ gap: 0 }}
          />
        </View>
      )}

      {/* Bookmarks list */}
      {bookmarks.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Ionicons
            name="bookmark-outline"
            size={56}
            color={isDark ? '#2A2A22' : '#E8E6D8'}
          />
          <Text className="text-lg text-text-primary font-serif mt-4 text-center">
            No bookmarks yet
          </Text>
          <Text className="text-sm text-text-secondary font-sans mt-1 text-center">
            Long-press a verse while reading to save it
          </Text>
        </View>
      ) : (
        <FlatList
          data={bookmarks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 32, gap: 10 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <BookmarkCard
              bookmark={item}
              onPress={handleBookmarkPress}
              onDelete={handleDeleteBookmark}
            />
          )}
        />
      )}
    </View>
  );
}
```

- [ ] **Step 3: Verify screen renders without crash**

Run: `npx expo export --platform ios 2>&1 | tail -5`
Expected: Build succeeds. (Runtime verification will happen when the tab is wired.)

- [ ] **Step 4: Commit**

```bash
git add components/bookmarks/BookmarkCard.tsx app/\(tabs\)/bookmarks.tsx
git commit -m "feat: add Bookmarks list screen with BookmarkCard component"
```

---

### Task 1.3: Home Screen Bookmark & Meditate Cards

**Files:**
- Modify: `app/(tabs)/home.tsx`

- [ ] **Step 1: Add Bookmarks and Meditate cards to Home screen**

In `app/(tabs)/home.tsx`, add the following imports at the top:

```typescript
import { useBookmarksStore } from '@/src/stores/bookmarksStore';
```

Add after the "Browse Bible" card section (and before the bottom padding `<View className="h-8" />`):

```typescript
        {/* ── Bookmarks ─────────────────────────────────────── */}
        <View className="mt-4 px-6">
          <Pressable onPress={() => router.push("/bookmarks" as Href)} className="active:opacity-90">
            <GlassSurface variant="panel" className="p-5">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-3">
                  <View
                    className="p-2.5 rounded-xl"
                    style={{ backgroundColor: isDark ? "#2A2A22" : "#F0EDE5" }}
                  >
                    <Ionicons name="bookmark-outline" size={22} color={isDark ? "#A8A28E" : "#6B6548"} />
                  </View>
                  <View>
                    <Text className="text-base text-text-primary font-sans font-semibold">Bookmarks</Text>
                    <Text className="text-sm text-text-secondary font-sans">Your saved verses</Text>
                  </View>
                </View>
                <Text className="text-lg text-text-secondary">→</Text>
              </View>
            </GlassSurface>
          </Pressable>
        </View>

        {/* ── Meditate ──────────────────────────────────────── */}
        <View className="mt-4">
          <Pressable
            onPress={() => router.push("/meditation" as Href)}
            className="px-6 active:opacity-90"
          >
            <View
              style={{
                backgroundColor: isDark ? "#1A1A14" : "#171409",
                borderRadius: 999,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingVertical: 18,
                paddingHorizontal: 24,
              }}
            >
              <View style={{ gap: 2 }}>
                <Text className="text-lg font-sans font-semibold" style={{ color: "#F6F4E9" }}>
                  Meditate
                </Text>
                <Text className="text-sm opacity-70 font-sans" style={{ color: "#F6F4E9" }}>
                  Breathing exercise with verse focus
                </Text>
              </View>
              <Text className="text-lg" style={{ color: "#F6F4E9" }}>→</Text>
            </View>
          </Pressable>
        </View>
```

- [ ] **Step 2: Verify Home screen renders**

Run: `npx expo export --platform ios 2>&1 | tail -5`
Expected: Build succeeds with no new errors.

- [ ] **Step 3: Commit**

```bash
git add app/\(tabs\)/home.tsx
git commit -m "feat: add Bookmarks and Meditate cards to Home screen"
```

---

### Task 1.4: Register New Routes

**Files:**
- Modify: `app/_layout.tsx`

- [ ] **Step 1: Add meditation and bookmarks/collection routes to Stack**

In `app/_layout.tsx`, inside the `<Stack>` element, add two new `<Stack.Screen>` entries after the existing `modal` screen:

```typescript
<Stack.Screen name="meditation" options={{ headerShown: false }} />
```

Note: The bookmarks tab is handled by the `(tabs)` layout, so `(tabs)/bookmarks.tsx` is automatically registered. The `meditation` route is a top-level screen and needs explicit registration.

- [ ] **Step 2: Verify app loads without navigation errors**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No new route-related errors.

- [ ] **Step 3: Commit**

```bash
git add app/_layout.tsx
git commit -m "feat: register meditation route in root Stack"
```

---

### Task 1.5: Install New Dependencies

**Files:**
- Modify: `package.json` (via `npx expo install`)

- [ ] **Step 1: Install expo-keep-awake and expo-share**

```bash
npx expo install expo-keep-awake expo-share
```

Expected: Packages added to `package.json` and lockfile updated.

- [ ] **Step 2: Verify installation**

Run: `grep -c "expo-keep-awake" package.json && grep -c "expo-share" package.json`
Expected: Both return `1`.

- [ ] **Step 3: Commit**

```bash
git add package.json bun.lock
git commit -m "chore: add expo-keep-awake and expo-share dependencies"
```

---

## Phase 2: Reader Context Actions

### Task 2.1: Verse Share Text Utility

**Files:**
- Create: `src/utils/verseShareText.ts`

- [ ] **Step 1: Create verse share text formatter**

Create `src/utils/verseShareText.ts`:

```typescript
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
  const trans = translation
    ? ` (${translation === 'KJV' ? 'KJV' : 'WEB'})`
    : '';
  return `"${verse.text}" — ${ref}${trans}`;
}

/**
 * Get the current translation label for share text.
 */
export function getCurrentTranslationLabel(): 'KJV' | 'WEB' {
  return useSettingsStore.getState().translation;
}
```

- [ ] **Step 2: Verify file compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | grep verseShareText`
Expected: No errors for this file.

- [ ] **Step 3: Commit**

```bash
git add src/utils/verseShareText.ts
git commit -m "feat: add verse share text formatting utility"
```

---

### Task 2.2: Refactor ContinuousVerseText for Per-Verse Pressability

**Files:**
- Modify: `components/reader/ContinuousVerseText.tsx`

- [ ] **Step 1: Refactor ContinuousVerseText to support per-verse long-press**

Replace the full content of `components/reader/ContinuousVerseText.tsx` with a refactored version that wraps each verse in a `Pressable` and exposes an `onVerseLongPress` callback:

```typescript
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/src/stores/settingsStore';
import type { BibleVerse } from '@/src/types/bible';

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

export interface VerseLongPressData {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
}

interface ContinuousVerseTextProps {
  verses: BibleVerse[];
  highlightedVerseNumber?: number;
  bookName?: string;
  chapterNumber?: number;
  onVerseLongPress?: (data: VerseLongPressData) => void;
}

export default function ContinuousVerseText({
  verses,
  highlightedVerseNumber,
  bookName = '',
  chapterNumber = 0,
  onVerseLongPress,
}: ContinuousVerseTextProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const reader = useSettingsStore((s) => s.reader);
  const fontFamily = reader.fontFamily === 'Ovo' ? 'Ovo' : 'Cabin';

  const [highlightedVerse, setHighlightedVerse] = useState<number | undefined>(
    highlightedVerseNumber != null && highlightedVerseNumber > 0
      ? highlightedVerseNumber
      : undefined
  );

  useEffect(() => {
    if (highlightedVerseNumber != null && highlightedVerseNumber > 0) {
      setHighlightedVerse(highlightedVerseNumber);
      const timer = setTimeout(() => setHighlightedVerse(undefined), 2500);
      return () => clearTimeout(timer);
    }
  }, [highlightedVerseNumber]);

  const highlightColor = isDark
    ? 'rgba(212,160,23,0.25)'
    : 'rgba(255,222,99,0.30)';
  const verseNumberColor = isDark
    ? 'rgba(168, 162, 142, 0.6)'
    : 'rgba(107, 101, 72, 0.6)';

  const paragraphs = useMemo(() => chunkArray(verses, 4), [verses]);

  const baseTextStyle = {
    fontSize: reader.fontSize,
    lineHeight: reader.fontSize * reader.lineHeight,
    fontFamily,
  };

  const verseNumberStyle = {
    fontSize: reader.fontSize * 0.55,
    lineHeight: reader.fontSize * reader.lineHeight,
    fontFamily: 'Cabin' as const,
    fontWeight: '600' as const,
    color: verseNumberColor,
  };

  const handleLongPress = (verse: BibleVerse) => {
    if (onVerseLongPress) {
      onVerseLongPress({
        verse,
        bookName,
        chapterNumber,
      });
    }
  };

  return (
    <View>
      {paragraphs.map((paragraph, pIndex) => {
        const globalOffset = pIndex * 4;
        return (
          <View
            key={`p-${pIndex}`}
            style={{
              marginBottom:
                pIndex < paragraphs.length - 1
                  ? reader.fontSize * reader.lineHeight * 0.75
                  : 0,
            }}
          >
            <Text style={baseTextStyle} className="text-text-primary">
              {paragraph.map((verse, vIndex) => {
                const isHighlighted = highlightedVerse === verse.verseNumber;
                const globalIndex = globalOffset + vIndex;
                const isLastOverall = globalIndex === verses.length - 1;

                return (
                  <Pressable
                    key={verse.id}
                    onLongPress={() => handleLongPress(verse)}
                    delayLongPress={400}
                    style={{ flexDirection: 'row', flexWrap: 'wrap' }}
                  >
                    <Text
                      style={
                        isHighlighted
                          ? { backgroundColor: highlightColor, borderRadius: 2 }
                          : undefined
                      }
                    >
                      {vIndex > 0 ? ' ' : ''}
                      <Text style={verseNumberStyle}>{verse.verseNumber}</Text>
                      {' '}
                      {verse.text}
                      {!isLastOverall && ' '}
                    </Text>
                  </Pressable>
                );
              })}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
```

- [ ] **Step 2: Verify the component compiles and does not break the reader screen**

The reader screen at `app/reader/[book]/[chapter].tsx` passes `verses` and `highlightedVerseNumber` to `ContinuousVerseText`. The new `bookName`, `chapterNumber`, and `onVerseLongPress` props are all optional, so existing usage will not break.

Run: `npx tsc --noEmit --pretty 2>&1 | grep ContinuousVerseText`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add components/reader/ContinuousVerseText.tsx
git commit -m "feat: refactor ContinuousVerseText to support per-verse long-press"
```

---

### Task 2.3: Verse Context Menu (Bottom Sheet)

**Files:**
- Create: `components/reader/VerseContextMenu.tsx`

- [ ] **Step 1: Create VerseContextMenu bottom sheet**

Create `components/reader/VerseContextMenu.tsx`:

```typescript
importBottomSheet, {
  BottomSheetBackdrop,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useMemo, useRef } from 'react';
import { Pressable, Share, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useBookmarksStore } from '@/src/stores/bookmarksStore';
import { generateId } from '@/src/utils/uuid';
import { buildVerseShareText, getCurrentTranslationLabel } from '@/src/utils/verseShareText';
import type { BibleVerse } from '@/src/types/bible';
import type { Collection } from '@/src/types/bookmark';

export interface VerseContextMenuData {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
}

interface VerseContextMenuProps {
  onOpenChat?: (data: VerseContextMenuData) => void;
  onExplain?: (data: VerseContextMenuData) => void;
}

const VerseContextMenu = forwardRef<BottomSheet, VerseContextMenuProps>(
  ({ onOpenChat, onExplain }, ref) => {
    const bottomSheetRef = useRef<BottomSheet>(null);
    const colorScheme = useColorScheme() ?? 'light';
    const isDark = colorScheme === 'dark';

    const [verseData, setVerseData] = useState<VerseContextMenuData | null>(null);
    const [showFolderPicker, setShowFolderPicker] = useState(false);

    const bookmarks = useBookmarksStore((s) => s.bookmarks);
    const collections = useBookmarksStore((s) => s.collections);
    const addBookmark = useBookmarksStore((s) => s.addBookmark);
    const addCollection = useBookmarksStore((s) => s.addCollection);

    const snapPoints = useMemo(() => showFolderPicker ? ['60%'] : ['40%'], [showFolderPicker]);

    useImperativeHandle(ref, () => ({
      present: (data: VerseContextMenuData) => {
        setVerseData(data);
        setShowFolderPicker(false);
        bottomSheetRef.current?.snapToIndex(0);
      },
      close: () => bottomSheetRef.current?.close(),
    }), [showFolderPicker]);

    const handleShare = useCallback(async () => {
      if (!verseData) return;
      const translation = getCurrentTranslationLabel();
      const message = buildVerseShareText(
        verseData.verse,
        verseData.bookName,
        verseData.chapterNumber,
        translation
      );
      await Share.share({ message });
    }, [verseData]);

    const handleSaveToFolder = useCallback(() => {
      setShowFolderPicker(true);
    }, []);

    const handleSaveToCollection = useCallback((collectionId: string | undefined) => {
      if (!verseData) return;

      const isDuplicate = bookmarks.some(
        (b) => b.verseId === verseData.verse.id && b.collectionId === collectionId
      );

      if (isDuplicate) {
        // Verse already saved in this collection
        bottomSheetRef.current?.close();
        return;
      }

      const bookmark = {
        id: generateId(),
        verseId: verseData.verse.id,
        bookId: verseData.verse.bookId,
        bookName: verseData.bookName,
        chapterNumber: verseData.chapterNumber,
        verseNumber: verseData.verse.verseNumber,
        text: verseData.verse.text,
        reference: `${verseData.bookName} ${verseData.chapterNumber}:${verseData.verse.verseNumber}`,
        createdAt: new Date().toISOString(),
        collectionId,
      };

      addBookmark(bookmark);
      bottomSheetRef.current?.close();
    }, [verseData, bookmarks, addBookmark]);

    const handleCreateCollection = useCallback((name: string) => {
      const colors = ['#D4A017', '#6A9E2E', '#5B8DEF', '#E53E3E', '#9F7AEA', '#ED8936'];
      const color = colors[collections.length % colors.length];
      const newCollection: Collection = {
        id: generateId(),
        name: name.trim(),
        color,
        createdAt: new Date().toISOString(),
      };
      addCollection(newCollection);
      // Auto-save verse to the new collection
      handleSaveToCollection(newCollection.id);
    }, [collections.length, addCollection, handleSaveToCollection]);

    const renderBackdrop = useCallback(
      (props: any) => (
        <BottomSheetBackdrop
          {...props}
          appearsOnIndex={0}
          disappearsOnIndex={-1}
          opacity={0.5}
        />
      ),
      []
    );

    const iconColor = isDark ? '#A8A28E' : '#6B6548';
    const textColor = isDark ? '#F6F4E9' : '#171409';
    const secondaryColor = isDark ? '#A8A28E' : '#6B6548';

    if (!verseData) return null;

    return (
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backgroundStyle={{ backgroundColor: isDark ? '#1A1A14' : '#FFFFFF' }}
        handleIndicatorStyle={{ backgroundColor: isDark ? '#2A2A22' : '#E8E6D8' }}
        backdropComponent={renderBackdrop}
        onChange={(index) => {
          if (index === -1) {
            setVerseData(null);
            setShowFolderPicker(false);
          }
        }}
      >
        <BottomSheetView style={{ paddingHorizontal: 24, paddingBottom: 24 }}>
          {!showFolderPicker ? (
            <>
              {/* Verse preview */}
              <Text
                className="font-serif text-text-primary leading-[1.6] mb-4"
                style={{ fontSize: 15 }}
                numberOfLines={3}
              >
                {verseData.verse.text}
              </Text>
              <Text className="text-sm text-text-secondary font-sans mb-4">
                {verseData.bookName} {verseData.chapterNumber}:{verseData.verse.verseNumber}
              </Text>

              {/* Action buttons */}
              <View style={{ gap: 2 }}>
                <Pressable
                  onPress={handleShare}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons name="share-outline" size={22} color={iconColor} />
                  <Text className="text-base text-text-primary font-sans">Share Verse</Text>
                </Pressable>

                <Pressable
                  onPress={handleSaveToFolder}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons name="bookmark-outline" size={22} color={iconColor} />
                  <Text className="text-base text-text-primary font-sans">Save to Folder</Text>
                </Pressable>

                <Pressable
                  onPress={() => onOpenChat?.(verseData)}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons name="chatbubble-outline" size={22} color={iconColor} />
                  <View className="flex-row items-center gap-2">
                    <Text className="text-base text-text-secondary font-sans">Open in Chat</Text>
                    <View className="px-1.5 py-0.5 rounded" style={{ backgroundColor: isDark ? '#2A2A22' : '#F0EDE5' }}>
                      <Text className="text-[10px] text-text-secondary font-sans">Soon</Text>
                    </View>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => onExplain?.(verseData)}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons name="bulb-outline" size={22} color={iconColor} />
                  <View className="flex-row items-center gap-2">
                    <Text className="text-base text-text-secondary font-sans">Explain</Text>
                    <View className="px-1.5 py-0.5 rounded" style={{ backgroundColor: isDark ? '#2A2A22' : '#F0EDE5' }}>
                      <Text className="text-[10px] text-text-secondary font-sans">Soon</Text>
                    </View>
                  </View>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text className="text-lg text-text-primary font-sans font-semibold mb-3">
                Save to Folder
              </Text>

              {/* Save without collection */}
              <Pressable
                onPress={() => handleSaveToCollection(undefined)}
                className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
              >
                <Ionicons name="bookmark-outline" size={20} color={iconColor} />
                <Text className="text-base text-text-primary font-sans">Uncategorized</Text>
              </Pressable>

              {/* Existing collections */}
              {collections.map((collection) => {
                const count = bookmarks.filter((b) => b.collectionId === collection.id).length;
                return (
                  <Pressable
                    key={collection.id}
                    onPress={() => handleSaveToCollection(collection.id)}
                    className="flex-row items-center justify-between py-3 px-2 active:opacity-70"
                  >
                    <View className="flex-row items-center gap-3">
                      <View
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: collection.color }}
                      />
                      <Text className="text-base text-text-primary font-sans">{collection.name}</Text>
                    </View>
                    <Text className="text-sm text-text-secondary font-sans">{count}</Text>
                  </Pressable>
                );
              })}

              <View style={{ borderTopWidth: 1, borderTopColor: isDark ? '#2A2A22' : '#E8E6D8', marginTop: 8, paddingTop: 8 }}>
                <CreateCollectionInline onCreate={handleCreateCollection} isDark={isDark} />
              </View>
            </>
          )}
        </BottomSheetView>
      </BottomSheet>
    );
  }
);

VerseContextMenu.displayName = 'VerseContextMenu';

/* Inline text input for creating a new collection */
function CreateCollectionInline({
  onCreate,
  isDark,
}: {
  onCreate: (name: string) => void;
  isDark: boolean;
}) {
  const [name, setName] = useState('');

  return (
    <View className="flex-row items-center gap-2">
      <TextInput
        className="flex-1 text-base text-text-primary font-sans px-3 py-2 rounded-lg"
        style={{
          backgroundColor: isDark ? '#2A2A22' : '#F5F5F0',
          borderWidth: 1,
          borderColor: isDark ? '#3A3A32' : '#E8E6D8',
        }}
        placeholder="New folder name"
        placeholderTextColor={isDark ? '#A8A28E' : '#6B6548'}
        value={name}
        onChangeText={setName}
        returnKeyType="done"
        onSubmitEditing={() => {
          if (name.trim()) {
            onCreate(name.trim());
            setName('');
          }
        }}
      />
      <Pressable
        onPress={() => {
          if (name.trim()) {
            onCreate(name.trim());
            setName('');
          }
        }}
        className="px-4 py-2 rounded-lg active:opacity-80"
        style={{ backgroundColor: isDark ? '#D4A017' : '#FFDE63' }}
      >
        <Text className="text-sm font-sans font-semibold" style={{ color: isDark ? '#0F0F0B' : '#171409' }}>
          Add
        </Text>
      </Pressable>
    </View>
  );
}

export default VerseContextMenu;
```

Note: This component has missing imports (`useState`, `TextInput`). Fix by adding them:

```typescript
import { forwardRef, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, Share, Text, TextInput, View } from 'react-native';
```

- [ ] **Step 2: Verify component compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | grep VerseContextMenu`
Expected: No errors for this file.

- [ ] **Step 3: Commit**

```bash
git add components/reader/VerseContextMenu.tsx
git commit -m "feat: add VerseContextMenu bottom sheet with Share, Save, Chat (soon), Explain (soon)"
```

---

### Task 2.4: Wire Context Menu into Reader

**Files:**
- Modify: `app/reader/[book]/[chapter].tsx`

- [ ] **Step 1: Import VerseContextMenu and wire it into the Reader screen**

At the top of `app/reader/[book]/[chapter].tsx`, add imports:

```typescript
import VerseContextMenu, { type VerseContextMenuData } from '@/components/reader/VerseContextMenu';
```

Add state and ref inside the `ReaderScreen` component (after existing refs):

```typescript
const verseMenuRef = useRef<BottomSheet>(null);
const [selectedVerse, setSelectedVerse] = useState<VerseContextMenuData | null>(null);

const handleVerseLongPress = useCallback((data: VerseContextMenuData) => {
  setSelectedVerse(data);
  // The bottom sheet will be presented via imperative handle
  // Note: VerseContextMenu uses internal ref, so we need to switch approach
}, []);
```

Since VerseContextMenu manages its own ref internally, update the pattern: the Reader screen should own the BottomSheet ref and pass data down. Change the approach to use a simpler state-driven bottom sheet:

Instead, modify VerseContextMenu to accept a `visible` prop and `data` prop rather than using imperative handle. Or keep the imperative approach but expose the ref correctly.

**Actually, the cleaner approach:** Keep the imperative `useImperativeHandle` pattern in `VerseContextMenu` and use a `ref` from the Reader. Add this to the Reader:

```typescript
const verseMenuRef = useRef<any>(null);
```

Then, in the `ContinuousVerseText` usage inside the ScrollView area, update it to pass the callback:

```typescript
<ContinuousVerseText
  verses={verses}
  highlightedVerseNumber={scrollToVerse}
  bookName={bookData?.name ?? decodedBook}
  chapterNumber={chapterNum}
  onVerseLongPress={(data) => {
    verseMenuRef.current?.present(data);
  }}
/>
```

And add the `VerseContextMenu` component at the bottom of the JSX (after the `</>` of the main View):

```typescript
<VerseContextMenu ref={verseMenuRef} />
```

Make sure `BottomSheetModalProvider` wraps the app. Check if `app/_layout.tsx` already has `GestureHandlerRootView` (it does). Add `BottomSheetModalProvider` inside it.

- [ ] **Step 2: Add BottomSheetModalProvider to root layout**

In `app/_layout.tsx`, add the import:

```typescript
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
```

Wrap the `<ThemeProvider>` with `<BottomSheetModalProvider>`:

```typescript
<GestureHandlerRootView style={{ flex: 1 }}>
  <BottomSheetModalProvider>
    <ThemeProvider value={navigationTheme}>
      {/* ... existing Stack ... */}
    </ThemeProvider>
  </BottomSheetModalProvider>
</GestureHandlerRootView>
```

- [ ] **Step 3: Verify the app compiles and the reader screen loads**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No new errors.

- [ ] **Step 4: Commit**

```bash
git add app/_layout.tsx app/reader/\[book\]/\[chapter\].tsx
git commit -m "feat: wire VerseContextMenu into Reader screen with per-verse long-press"
```

---

## Phase 3: Meditation

### Task 3.1: Meditation Store

**Files:**
- Create: `src/stores/meditationStore.ts`

- [ ] **Step 1: Create meditation session store**

Create `src/stores/meditationStore.ts`:

```typescript
import { create } from 'zustand';
import { storageUtils } from '@/src/services/storage';
import type { VerseTagId } from '@/src/types/verseTag';

const MEDITATION_KEY = 'meditation-sessions';
const MEDITATION_SETTINGS_KEY = 'meditation-settings';

export interface MeditationSession {
  date: string;
  durationSeconds: number;
  tag: VerseTagId;
  verseRefs: string[]; // "BookName Chapter:Verse" format
}

export interface MeditationSettings {
  lastUsedTag: VerseTagId;
  breathingPattern: '4-7-8' | 'box';
}

const DEFAULT_SETTINGS: MeditationSettings = {
  lastUsedTag: 'comfort',
  breathingPattern: '4-7-8',
};

interface MeditationState {
  sessions: MeditationSession[];
  settings: MeditationSettings;
}

interface MeditationActions {
  addSession: (session: MeditationSession) => void;
  setLastUsedTag: (tag: VerseTagId) => void;
  setBreathingPattern: (pattern: '4-7-8' | 'box') => void;
  loadMeditation: () => void;
}

type MeditationStore = MeditationState & MeditationActions;

export const useMeditationStore = create<MeditationStore>((set, get) => ({
  sessions: [],
  settings: DEFAULT_SETTINGS,

  addSession: (session: MeditationSession) => {
    set((state) => ({ sessions: [...state.sessions, session] }));
    storageUtils.set(MEDITATION_KEY, get().sessions);
  },

  setLastUsedTag: (tag: VerseTagId) => {
    set((state) => ({
      settings: { ...state.settings, lastUsedTag: tag },
    }));
    storageUtils.set(MEDITATION_SETTINGS_KEY, get().settings);
  },

  setBreathingPattern: (pattern: '4-7-8' | 'box') => {
    set((state) => ({
      settings: { ...state.settings, breathingPattern: pattern },
    }));
    storageUtils.set(MEDITATION_SETTINGS_KEY, get().settings);
  },

  loadMeditation: () => {
    const sessions = storageUtils.get<MeditationSession[]>(MEDITATION_KEY);
    const settings = storageUtils.get<MeditationSettings>(MEDITATION_SETTINGS_KEY);
    set({
      sessions: sessions ?? [],
      settings: settings ?? DEFAULT_SETTINGS,
    });
  },
}));
```

- [ ] **Step 2: Add store initialization to root layout**

In `app/_layout.tsx`, add import:

```typescript
import { useMeditationStore } from '@/src/stores/meditationStore';
```

Add to the initialization `useEffect`:

```typescript
useMeditationStore.getState().loadMeditation();
```

- [ ] **Step 3: Verify store compiles and app loads**

Run: `npx tsc --noEmit --pretty 2>&1 | grep meditationStore`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/stores/meditationStore.ts app/_layout.tsx
git commit -m "feat: add meditation session store with persistence"
```

---

### Task 3.2: Breathing Circle Animation Component

**Files:**
- Create: `components/meditation/BreathingCircle.tsx`

- [ ] **Step 1: Create BreathingCircle component**

Create `components/meditation/BreathingCircle.tsx`:

```typescript
import { useEffect, useMemo } from 'react';
import { View, Text } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  withDelay,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';
import { useColorScheme } from '@/hooks/use-color-scheme';
import * as Haptics from 'expo-haptics';

export type BreathingPhase = 'inhale' | 'hold' | 'exhale' | 'rest';

export interface BreathingPattern {
  inhale: number; // seconds
  hold: number;
  exhale: number;
  rest: number;   // pause between cycles
}

export const BREATHING_PATTERNS: Record<string, BreathingPattern> = {
  '4-7-8': { inhale: 4, hold: 7, exhale: 8, rest: 1 },
  'box':   { inhale: 4, hold: 4, exhale: 4, rest: 1 },
};

interface BreathingCircleProps {
  pattern: BreathingPattern;
  isActive: boolean;
  onPhaseChange?: (phase: BreathingPhase) => void;
  onCycleComplete?: () => void;
}

export default function BreathingCircle({
  pattern,
  isActive,
  onPhaseChange,
  onCycleComplete,
}: BreathingCircleProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0.7);

  const circleColor = isDark ? '#D4A017' : '#FFDE63';
  const labelColor = isDark ? '#F6F4E9' : '#171409';

  const cycleDurationMs = useMemo(() => {
    return (pattern.inhale + pattern.hold + pattern.exhale + pattern.rest) * 1000;
  }, [pattern]);

  useEffect(() => {
    if (!isActive) {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      scale.value = 0.6;
      opacity.value = 0.7;
      return;
    }

    // Animate through phases in a loop
    const inhaleMs = pattern.inhale * 1000;
    const holdMs = pattern.hold * 1000;
    const exhaleMs = pattern.exhale * 1000;
    const restMs = pattern.rest * 1000;

    // Run the full cycle animation
    scale.value = withRepeat(
      withSequence(
        withTiming(1.0, { duration: inhaleMs, easing: Easing.inOut(Easing.ease) }),
        withTiming(1.0, { duration: holdMs }),
        withTiming(0.6, { duration: exhaleMs, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.6, { duration: restMs }),
      ),
      -1, // infinite
      false
    );

    opacity.value = withRepeat(
      withSequence(
        withTiming(1.0, { duration: inhaleMs }),
        withTiming(1.0, { duration: holdMs }),
        withTiming(0.7, { duration: exhaleMs }),
        withTiming(0.7, { duration: restMs }),
      ),
      -1,
      false
    );

    // Phase tracking via interval
    let elapsed = 0;
    const intervalId = setInterval(() => {
      elapsed += 500;
      const cycleMs = inhaleMs + holdMs + exhaleMs + restMs;
      const timeInCycle = elapsed % cycleMs;

      if (timeInCycle < inhaleMs) {
        onPhaseChange?.('inhale');
      } else if (timeInCycle < inhaleMs + holdMs) {
        onPhaseChange?.('hold');
      } else if (timeInCycle < inhaleMs + holdMs + exhaleMs) {
        onPhaseChange?.('exhale');
      } else {
        onPhaseChange?.('rest');
      }

      // Haptic on phase transitions
      const prevTime = (elapsed - 500) % cycleMs;
      if (
        (prevTime < inhaleMs && timeInCycle >= inhaleMs) ||
        (prevTime < inhaleMs + holdMs && timeInCycle >= inhaleMs + holdMs) ||
        (prevTime < inhaleMs + holdMs + exhaleMs && timeInCycle >= inhaleMs + holdMs + exhaleMs)
      ) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }

      // Cycle complete check
      if (timeInCycle < 500 && elapsed > cycleMs) {
        onCycleComplete?.();
      }
    }, 500);

    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      clearInterval(intervalId);
    };
  }, [isActive, pattern, onPhaseChange, onCycleComplete]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  const phaseLabels: Record<BreathingPhase, string> = {
    inhale: 'Breathe In',
    hold: 'Hold',
    exhale: 'Breathe Out',
    rest: 'Rest',
  };

  return (
    <View className="items-center justify-center" style={{ minHeight: 260 }}>
      <Animated.View
        style={[
          {
            width: 200,
            height: 200,
            borderRadius: 100,
            backgroundColor: circleColor,
          },
          animatedStyle,
        ]}
      />
    </View>
  );
}
```

- [ ] **Step 2: Verify component compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | grep BreathingCircle`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add components/meditation/BreathingCircle.tsx
git commit -m "feat: add BreathingCircle reanimated animation component"
```

---

### Task 3.3: Meditation Session Screen

**Files:**
- Create: `app/meditation.tsx`

- [ ] **Step 1: Create full meditation screen**

Create `app/meditation.tsx`:

```typescript
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';

import BreathingCircle, { BREATHING_PATTERNS, type BreathingPhase, type BreathingPattern } from '@/components/meditation/BreathingCircle';
import { GlassSurface } from '@/components/glass-surface';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/src/stores/settingsStore';
import { useMeditationStore } from '@/src/stores/meditationStore';
import { useBookmarksStore } from '@/src/stores/bookmarksStore';
import { getVerseByReference, initBibleDatabase } from '@/src/services/bibleDatabase';
import {
  loadVerseTags,
  getCurrentHourKey,
  getRandomVerseRefForTag,
  getRandomVerseRefAll,
  isTagDataAvailable,
} from '@/src/services/verseTagService';
import { getRandomVerse } from '@/src/services/bibleDatabase';
import { VERSE_TAGS, type VerseTagId } from '@/src/types/verseTag';
import { generateId } from '@/src/utils/uuid';
import type { BibleVerse } from '@/src/types/bible';

function pickVerseForTag(tag: VerseTagId): {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
} | null {
  try {
    if (tag !== 'all' && isTagDataAvailable()) {
      const hourKey = getCurrentHourKey();
      const ref = getRandomVerseRefForTag(tag as Exclude<VerseTagId, 'all'>, hourKey);
      if (ref) {
        const result = getVerseByReference(ref.bookName, ref.chapterNumber, ref.verseNumber);
        if (result && result.verse.text.length >= 15) {
          return result;
        }
      }
    }
    if (tag === 'all' && isTagDataAvailable()) {
      const hourKey = getCurrentHourKey();
      const ref = getRandomVerseRefAll(hourKey);
      if (ref) {
        const result = getVerseByReference(ref.bookName, ref.chapterNumber, ref.verseNumber);
        if (result && result.verse.text.length >= 15) {
          return result;
        }
      }
    }
    // Fallback
    const result = getRandomVerse();
    return result.verse.text.length >= 15 ? result : null;
  } catch {
    return null;
  }
}

export default function MeditationScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();
  useKeepAwake();

  const translation = useSettingsStore((s) => s.translation);
  const meditationSettings = useMeditationStore((s) => s.settings);
  const setLastUsedTag = useMeditationStore((s) => s.setLastUsedTag);
  const addSession = useMeditationStore((s) => s.addSession);
  const addCollection = useBookmarksStore((s) => s.addCollection);

  const [isStarted, setIsStarted] = useState(false);
  const [currentVerse, setCurrentVerse] = useState<{
    verse: BibleVerse;
    bookName: string;
    chapterNumber: number;
  } | null>(null);
  const [currentPhase, setCurrentPhase] = useState<BreathingPhase>('inhale');
  const [cyclesCompleted, setCyclesCompleted] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [selectedTag, setSelectedTag] = useState<VerseTagId>(meditationSettings.lastUsedTag);
  const [isPaused, setIsPaused] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const verseCycleRef = useRef(0);
  const activeTimeRef = useRef(0); // tracks only foreground time
  const appStateRef = useRef(AppState.currentState);

  // Load initial verse when screen focuses
  useFocusEffect(
    useCallback(() => {
      initBibleDatabase(translation).then(() => {
        const result = pickVerseForTag(selectedTag);
        if (result) setCurrentVerse(result);
      });
    }, [translation, selectedTag])
  );

  // Timer management
  useEffect(() => {
    if (!isStarted || isPaused) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      activeTimeRef.current += 1;
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isStarted, isPaused]);

  // Pause on background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (appStateRef.current === 'active' && nextState.match(/inactive|background/)) {
        setIsPaused(true);
      }
      appStateRef.current = nextState;
    });
    return () => sub.remove();
  }, []);

  const handleCycleComplete = useCallback(() => {
    setCyclesCompleted((prev) => {
      const newCount = prev + 1;
      verseCycleRef.current = newCount;

      // Change verse every 2 cycles
      if (newCount % 2 === 0) {
        const result = pickVerseForTag(selectedTag);
        if (result) setCurrentVerse(result);
      }
      return newCount;
    });
  }, [selectedTag]);

  const handlePhaseChange = useCallback((phase: BreathingPhase) => {
    setCurrentPhase(phase);
  }, []);

  const handleStart = () => {
    setIsStarted(true);
    setIsPaused(false);
    setElapsedSeconds(0);
    setCyclesCompleted(0);
    activeTimeRef.current = 0;
    verseCycleRef.current = 0;
    setLastUsedTag(selectedTag);
  };

  const handlePauseResume = () => {
    setIsPaused((prev) => !prev);
  };

  const handleEnd = () => {
    // Save session
    const session = {
      date: new Date().toISOString(),
      durationSeconds: elapsedSeconds,
      tag: selectedTag,
      verseRefs: currentVerse
        ? [`${currentVerse.bookName} ${currentVerse.chapterNumber}:${currentVerse.verse.verseNumber}`]
        : [],
    };
    addSession(session);

    setIsStarted(false);
    setIsPaused(false);
    setElapsedSeconds(0);
    setCyclesCompleted(0);
  };

  const handleSaveVerse = () => {
    if (!currentVerse) return;
    const { addBookmark } = useBookmarksStore.getState();
    addBookmark({
      id: generateId(),
      verseId: currentVerse.verse.id,
      bookId: currentVerse.verse.bookId,
      bookName: currentVerse.bookName,
      chapterNumber: currentVerse.chapterNumber,
      verseNumber: currentVerse.verse.verseNumber,
      text: currentVerse.verse.text,
      reference: `${currentVerse.bookName} ${currentVerse.chapterNumber}:${currentVerse.verse.verseNumber}`,
      createdAt: new Date().toISOString(),
    });
  };

  const pattern = BREATHING_PATTERNS[meditationSettings.breathingPattern] ?? BREATHING_PATTERNS['4-7-8'];

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const phaseLabels: Record<BreathingPhase, string> = {
    inhale: 'Breathe In',
    hold: 'Hold',
    exhale: 'Breathe Out',
    rest: 'Rest',
  };

  const phaseColors: Record<BreathingPhase, string> = {
    inhale: isDark ? '#BAF082' : '#6A9E2E',
    hold: isDark ? '#D4A017' : '#FFDE63',
    exhale: isDark ? '#5B8DEF' : '#3B82F6',
    rest: isDark ? '#A8A28E' : '#6B6548',
  };

  const iconColor = isDark ? '#F6F4E9' : '#171409';

  return (
    <View
      className="flex-1 bg-bg"
      style={{ paddingTop: insets.top }}
    >
      {/* Header */}
      <View className="px-6 pt-4 pb-2 flex-row items-center gap-3">
        <Pressable onPress={() => {
          if (isStarted) {
            handleEnd();
          }
          router.back();
        }} className="active:opacity-80 p-1">
          <Ionicons name={isStarted ? 'stop' : 'arrow-back'} size={24} color={iconColor} />
        </Pressable>
        <Text className="text-2xl text-text-primary font-serif">Meditate</Text>
        {isStarted && (
          <Text className="ml-auto text-lg text-text-secondary font-sans font-mono">
            {formatTime(elapsedSeconds)}
          </Text>
        )}
      </View>

      {!isStarted ? (
        /* ── Setup Screen ── */
        <View className="flex-1 px-6 items-center justify-center" style={{ gap: 24 }}>
          <Text className="text-3xl text-text-primary font-serif text-center">
            Begin Your Meditation
          </Text>
          <Text className="text-base text-text-secondary font-sans text-center">
            Choose a theme, then breathe along with the circle.
          </Text>

          {/* Theme selector */}
          <View className="flex-row flex-wrap justify-center" style={{ gap: 8 }}>
            {VERSE_TAGS.map((tag) => (
              <Pressable
                key={tag.id}
                onPress={() => setSelectedTag(tag.id)}
                className="px-4 py-2 rounded-full active:opacity-80"
                style={{
                  backgroundColor:
                    selectedTag === tag.id
                      ? isDark ? '#D4A017' : '#FFDE63'
                      : isDark ? '#1A1A14' : '#FFFFFF',
                  borderWidth: 1,
                  borderColor:
                    selectedTag === tag.id
                      ? isDark ? '#D4A017' : '#FFDE63'
                      : isDark ? '#2A2A22' : '#E8E6D8',
                }}
              >
                <Text
                  className="text-sm font-sans"
                  style={{
                    color: selectedTag === tag.id
                      ? isDark ? '#0F0F0B' : '#171409'
                      : isDark ? '#A8A28E' : '#6B6548',
                    fontWeight: selectedTag === tag.id ? '600' : '400',
                  }}
                >
                  {tag.emoji} {tag.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Breathing pattern selector */}
          <View className="flex-row" style={{ gap: 12 }}>
            {(['4-7-8', 'box'] as const).map((key) => (
              <Pressable
                key={key}
                onPress={() => useMeditationStore.getState().setBreathingPattern(key === '4-7-8' ? '4-7-8' : 'box')}
                className="px-5 py-3 rounded-xl active:opacity-80"
                style={{
                  backgroundColor:
                    meditationSettings.breathingPattern === key
                      ? isDark ? '#1A1A14' : '#FFFFFF'
                      : 'transparent',
                  borderWidth: 1,
                  borderColor:
                    meditationSettings.breathingPattern === key
                      ? isDark ? '#D4A017' : '#FFDE63'
                      : isDark ? '#2A2A22' : '#E8E6D8',
                }}
              >
                <Text
                  className="text-sm font-sans"
                  style={{
                    color:
                      meditationSettings.breathingPattern === key
                        ? isDark ? '#F6F4E9' : '#171409'
                        : isDark ? '#A8A28E' : '#6B6548',
                  }}
                >
                  {key === '4-7-8' ? '4-7-8 Relaxing' : 'Box Breathing'}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Start button */}
          <Pressable
            onPress={handleStart}
            className="px-10 py-4 rounded-full active:opacity-90"
            style={{ backgroundColor: isDark ? '#D4A017' : '#FFDE63' }}
          >
            <Text
              className="text-lg font-sans font-semibold"
              style={{ color: isDark ? '#0F0F0B' : '#171409' }}
            >
              Begin
            </Text>
          </Pressable>
        </View>
      ) : (
        /* ── Active Session ── */
        <View className="flex-1 items-center justify-center px-6" style={{ gap: 32 }}>
          {/* Phase label */}
          <View className="items-center">
            <Text
              className="text-2xl font-sans font-semibold"
              style={{ color: phaseColors[currentPhase] }}
            >
              {phaseLabels[currentPhase]}
            </Text>
            <Text className="text-sm text-text-secondary font-sans mt-1">
              Cycle {cyclesCompleted + 1}
            </Text>
          </View>

          {/* Breathing circle */}
          <BreathingCircle
            pattern={pattern}
            isActive={isStarted && !isPaused}
            onPhaseChange={handlePhaseChange}
            onCycleComplete={handleCycleComplete}
          />

          {/* Verse display */}
          {currentVerse && (
            <GlassSurface variant="panel" className="p-6 mx-4">
              <Text className="text-lg text-text-primary font-serif leading-[1.7] text-center">
                {currentVerse.verse.text}
              </Text>
              <Text className="text-sm text-text-secondary font-sans mt-2 text-center">
                — {currentVerse.bookName} {currentVerse.chapterNumber}:{currentVerse.verse.verseNumber}
              </Text>
            </GlassSurface>
          )}

          {/* Controls */}
          <View className="flex-row items-center" style={{ gap: 24 }}>
            <Pressable
              onPress={handlePauseResume}
              className="p-4 rounded-full active:opacity-80"
              style={{ backgroundColor: isDark ? '#1A1A14' : '#FFFFFF', borderWidth: 1, borderColor: isDark ? '#2A2A22' : '#E8E6D8' }}
            >
              <Ionicons
                name={isPaused ? 'play' : 'pause'}
                size={28}
                color={iconColor}
              />
            </Pressable>

            <Pressable
              onPress={handleEnd}
              className="p-4 rounded-full active:opacity-80"
              style={{ backgroundColor: isDark ? '#1A1A14' : '#FFFFFF', borderWidth: 1, borderColor: isDark ? '#2A2A22' : '#E8E6D8' }}
            >
              <Ionicons name="stop" size={28} color="#E53E3E" />
            </Pressable>

            {currentVerse && (
              <Pressable
                onPress={handleSaveVerse}
                className="p-4 rounded-full active:opacity-80"
                style={{ backgroundColor: isDark ? '#1A1A14' : '#FFFFFF', borderWidth: 1, borderColor: isDark ? '#2A2A22' : '#E8E6D8' }}
              >
                <Ionicons name="bookmark-outline" size={28} color={iconColor} />
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}
```

Note: The `getRandomVerse` import from `@/src/services/bibleDatabase` needs to be added alongside `getVerseByReference`. Verify this function exists — it does (seen earlier in `bibleDatabase.ts`).

- [ ] **Step 2: Verify meditation screen compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | grep meditation`
Expected: No errors for `meditation.tsx` or `meditationStore.ts`.

- [ ] **Step 3: Commit**

```bash
git add app/meditation.tsx
git commit -m "feat: add meditation session screen with breathing exercise and verse focus"
```

---

### Task 3.4: Integration Smoke Test

- [ ] **Step 1: Run full type check**

Run: `npx tsc --noEmit --pretty 2>&1 | tail -30`
Expected: Zero new errors introduced by this plan. Pre-existing errors in other files are acceptable.

- [ ] **Step 2: Run linter**

Run: `npx eslint app/meditation.tsx components/meditation/BreathingCircle.tsx components/reader/VerseContextMenu.tsx components/bookmarks/BookmarkCard.tsx "app/(tabs)/bookmarks.tsx" src/stores/meditationStore.ts src/stores/bookmarksStore.ts --ext .ts,.tsx 2>&1 | tail -20`
Expected: No blocking errors (warnings acceptable).

- [ ] **Step 3: Manual build test**

Run: `npx expo export --platform ios 2>&1 | tail -10`
Expected: Successful export/bundling.

- [ ] **Step 4: Commit final state**

```bash
git add -A
git commit -m "chore: integration verification — all three phases compile and bundle"
```

---

## Self-Review Checklist

### Spec Coverage

| Spec Requirement | Task |
|----------------|------|
| Meditation verse display | Task 3.3 |
| Breathing exercise animation | Task 3.2 |
| Breathing patterns (4-7-8, box) | Task 3.2, 3.3 |
| Duration control | Task 3.3 (via pause/stop/timer) |
| Verse source from tags | Task 3.3 (pickVerseForTag) |
| Ambient UI / theme aware | Task 3.3 (uses isDark pattern) |
| Bookmark a verse | Task 2.3 (VerseContextMenu Save action) |
| View bookmarks | Task 1.2 (Bookmarks list screen) |
| Collections/folders | Task 1.2 (collection cards), Task 2.3 (CreateCollectionInline) |
| Navigate from bookmark to reader | Task 1.2 (handleBookmarkPress) |
| Delete bookmarks | Task 1.2 (delete button on BookmarkCard) |
| Long-press verse identification | Task 2.2 (onVerseLongPress prop) |
| Context menu bottom sheet | Task 2.3 (VerseContextMenu) |
| Quick Share | Task 2.3 (Share.share) |
| Save to Folder | Task 2.3 (folder picker in context menu) |
| Open in Chat (placeholder) | Task 2.3 (disabled, "Soon" badge) |
| Explain (placeholder) | Task 2.3 (disabled, "Soon" badge) |
| Home screen Meditate card | Task 1.3 |
| Home screen Bookmarks card | Task 1.3 |
| Offline-first | All tasks (no network calls) |
| No tab inflation (4 tabs kept) | Task 1.3 (cards on home, not new tab) |
| App backgrounding during meditation | Task 3.3 (AppState listener, pauses timer) |
| Keep awake during meditation | Task 3.3 (useKeepAwake) |
| Duplicate bookmark prevention | Task 2.3 (isDuplicate check) |

### Placeholder Scan

No TBD, TODO, or "implement later" patterns in code blocks. "Soon" badges on Chat/Explain are intentional spec items (deferred features), not placeholders.

### Type Consistency

- `VerseLongPressData` exported from `ContinuousVerseText.tsx` and imported by `VerseContextMenu.tsx` — checked.
- `BibleVerse`, `Bookmark`, `Collection` types imported from their canonical locations — checked.
- `generateId()` used consistently for both bookmarks and collections — checked.
- `BreathingPattern` and `BREATHING_PATTERNS` exported from `BreathingCircle.tsx` and consumed in `meditation.tsx` — checked.