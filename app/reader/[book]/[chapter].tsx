import { Ionicons } from "@expo/vector-icons";
import { Href, router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import BookPicker, { type BookPickerRef } from "@/components/reader/BookPicker";
import ChapterNavigation from "@/components/reader/ChapterNavigation";
import ChapterPicker, { type ChapterPickerRef } from "@/components/reader/ChapterPicker";
import ContinuousVerseText, { type VerseLongPressData } from "@/components/reader/ContinuousVerseText";
import ReadingProgress from "@/components/reader/ReadingProgress";
import VerseContextMenu, { type VerseContextMenuRef, type VerseContextMenuData } from "@/components/reader/VerseContextMenu";
import { useToast } from "@/components/ui/Toast";
import { useColorScheme } from "@/hooks/use-color-scheme";
import {
  getBooks,
  getChapters,
  getVerses,
  initBibleDatabase,
} from "@/src/services/bibleDatabase";
import { useSettingsStore } from "@/src/stores/settingsStore";
import { useTranslationStore } from "@/src/stores/translationStore";
import { useStreakStore } from "@/src/stores/streakStore";
import type { BibleBook, BibleChapter, BibleVerse } from "@/src/types/bible";

export default function ReaderScreen() {
  const { book, chapter, scrollTo } = useLocalSearchParams<{
    book: string;
    chapter: string;
    scrollTo: string;
  }>();

  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const insets = useSafeAreaInsets();

  const chapterNum = parseInt(chapter ?? "1", 10) || 1;
  const decodedBook = decodeURIComponent(book ?? "");
  const scrollToVerse = parseInt(scrollTo ?? "0", 10) || 0;

  const [bookData, setBookData] = useState<BibleBook | null>(null);
  const [chapters, setChapters] = useState<BibleChapter[]>([]);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [appendedVerses, setAppendedVerses] = useState<Map<number, BibleVerse[]>>(new Map());
  const [isLoadingNext, setIsLoadingNext] = useState(false);

  const [displayedChapter, setDisplayedChapter] = useState(chapterNum);
  const activeTranslationId = useTranslationStore((s) => s.activeId);

  // ── Progress tracking ──
  const [progress, setProgress] = useState(0);
  const [isChapterComplete, setIsChapterComplete] = useState(false);
  const progressDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isChapterCompleteRef = useRef(false);

  // ── Swipe gesture tracking ──
  const touchStartRef = useRef({ x: 0, y: 0 });

  // ── Font size display ──
  const [displayFontSize, setDisplayFontSize] = useState(
    useSettingsStore.getState().reader.fontSize
  );

  useEffect(() => {
    setDisplayedChapter(chapterNum);
    displayedChapterRef.current = chapterNum;
  }, [chapterNum]);

  // Reset progress when navigating to a new chapter
  useEffect(() => {
    setProgress(0);
    setIsChapterComplete(false);
    isChapterCompleteRef.current = false;
  }, [decodedBook, chapterNum]);

  const allAppendedChapters = useMemo(
    () => Array.from(appendedVerses.keys()).sort((a, b) => a - b),
    [appendedVerses]
  );

  const nextBookInfo = useMemo(() => {
    if (!bookData) return null;
    const books = getBooks();
    const idx = books.findIndex((b) => b.id === bookData.id);
    if (idx >= 0 && idx < books.length - 1) {
      return books[idx + 1];
    }
    return null;
  }, [bookData]);

  const scrollRef = useRef<ScrollView>(null);
  const loadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chapterPositionsRef = useRef<Map<number, number>>(new Map());
  const versePositionsRef = useRef<Map<number, number>>(new Map());
  const displayedChapterRef = useRef(chapterNum);

  const readerStartTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);
  const scrollThresholdMetRef = useRef(false);
  const timeAccumulatedRef = useRef(0);
  const appStateRef = useRef(AppState.currentState);

  const bookPickerRef = useRef<BookPickerRef>(null);
  const chapterPickerRef = useRef<ChapterPickerRef>(null);
  const verseMenuRef = useRef<VerseContextMenuRef>(null);
  const toast = useToast();

  // ── Chapter navigation ──
  const goToNextChapter = useCallback(() => {
    if (chapterNum < chapters.length) {
      router.replace(`/reader/${encodeURIComponent(decodedBook)}/${chapterNum + 1}` as Href);
    }
  }, [chapterNum, chapters.length, decodedBook]);

  const goToPreviousChapter = useCallback(() => {
    if (chapterNum > 1) {
      router.replace(`/reader/${encodeURIComponent(decodedBook)}/${chapterNum - 1}` as Href);
    }
  }, [chapterNum, decodedBook]);

  // ── Font size controls ──
  const handleIncreaseFontSize = useCallback(() => {
    const current = useSettingsStore.getState().reader.fontSize;
    const next = Math.min(current + 1, 32);
    useSettingsStore.getState().setFontSize(next);
    setDisplayFontSize(next);
    toast.show(`${next}pt`, { type: 'info', duration: 1000 });
  }, [toast]);

  const handleDecreaseFontSize = useCallback(() => {
    const current = useSettingsStore.getState().reader.fontSize;
    const next = Math.max(current - 1, 12);
    useSettingsStore.getState().setFontSize(next);
    setDisplayFontSize(next);
    toast.show(`${next}pt`, { type: 'info', duration: 1000 });
  }, [toast]);

  const handleResetFontSize = useCallback(() => {
    useSettingsStore.getState().setFontSize(18);
    setDisplayFontSize(18);
    toast.show('18pt', { type: 'info', duration: 1000 });
  }, [toast]);

  const showInContextMenu = useSettingsStore((s) => s.ai.showInContextMenu);

  const handleOpenChat = useCallback((data: VerseContextMenuData) => {
    if (!useSettingsStore.getState().ai.enabled) {
      toast.show('Enable Aliw in Settings to use this feature.', { type: 'info' });
      return;
    }
    if (!data.verse.text?.trim()) {
      toast.show('Could not load verse text.', { type: 'error' });
      return;
    }
    const truncatedText = data.verse.text.slice(0, 500);
    const query = Object.entries({
      context: 'verse',
      bookName: data.bookName,
      chapter: String(data.chapterNumber),
      verse: String(data.verse.verseNumber),
      text: truncatedText,
    })
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    router.push(`/chat?${query}` as Href);
  }, [toast]);

  const handleExplain = useCallback((data: VerseContextMenuData) => {
    if (!useSettingsStore.getState().ai.enabled) {
      toast.show('Enable Aliw in Settings to use this feature.', { type: 'info' });
      return;
    }
    if (!data.verse.text?.trim()) {
      toast.show('Could not load verse text.', { type: 'error' });
      return;
    }
    const truncatedText = data.verse.text.slice(0, 500);
    const query = Object.entries({
      context: 'explain',
      bookName: data.bookName,
      chapter: String(data.chapterNumber),
      verse: String(data.verse.verseNumber),
      text: truncatedText,
    })
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    router.push(`/chat?${query}` as Href);
  }, [toast]);

  const handleVerseLongPress = useCallback((data: VerseLongPressData) => {
    verseMenuRef.current?.present({
      verse: data.verse,
      bookName: data.bookName,
      chapterNumber: data.chapterNumber,
    });
  }, []);

  useEffect(() => {
    const loadReader = async () => {
      setIsLoading(true);
      setAppendedVerses(new Map());
      setIsLoadingNext(false);
      chapterPositionsRef.current = new Map();
      versePositionsRef.current = new Map();

      try {
        const books = getBooks();
        const foundBook = books.find(
          (b) => b.name.toLowerCase() === decodedBook.toLowerCase()
        );

        if (!foundBook) {
          setBookData(null);
          setChapters([]);
          setVerses([]);
          setIsLoading(false);
          return;
        }

        setBookData(foundBook);
        const bookChapters = getChapters(foundBook.id);
        setChapters(bookChapters);

        const chapterExists = bookChapters.some(
          (c) => c.chapterNumber === chapterNum
        );

        if (chapterExists) {
          const chapterVerses = getVerses(foundBook.id, chapterNum);
          setVerses(chapterVerses);

          useStreakStore.getState().setLastReadPosition({
            bookName: foundBook.name,
            chapterNumber: chapterNum,
          });
        } else {
          setVerses([]);
        }
      } catch (e) {
        if (e instanceof Error && e.message.includes("not initialized")) {
          try {
            const activeTranslationId = useTranslationStore.getState().activeId;
            if (activeTranslationId) {
              await initBibleDatabase(activeTranslationId);
              const books = getBooks();
              const foundBook = books.find(
                (b) => b.name.toLowerCase() === decodedBook.toLowerCase()
              );

              if (!foundBook) {
                setBookData(null);
                setChapters([]);
                setVerses([]);
                setIsLoading(false);
                return;
              }

              setBookData(foundBook);
              const bookChapters = getChapters(foundBook.id);
              setChapters(bookChapters);

              const chapterExists = bookChapters.some(
                (c) => c.chapterNumber === chapterNum
              );

              if (chapterExists) {
                const chapterVerses = getVerses(foundBook.id, chapterNum);
                setVerses(chapterVerses);

                useStreakStore.getState().setLastReadPosition({
                  bookName: foundBook.name,
                  chapterNumber: chapterNum,
                });
              } else {
                setVerses([]);
              }
              return;
            }
          } catch (retryErr) {
            console.error("Reader retry failed:", retryErr);
          }
        }
        console.error("Reader load error:", e);
        setBookData(null);
        setChapters([]);
        setVerses([]);
      } finally {
        setIsLoading(false);
      }
    };

    loadReader();

    return () => {
      if (loadTimeoutRef.current) {
        clearTimeout(loadTimeoutRef.current);
        loadTimeoutRef.current = null;
      }
      if (progressDebounceRef.current) {
        clearTimeout(progressDebounceRef.current);
        progressDebounceRef.current = null;
      }
    };
  }, [decodedBook, chapterNum, activeTranslationId]);

  const tryRecordSession = useCallback(() => {
    if (sessionRecordedRef.current) return;
    if (!bookData) return;

    if (!scrollThresholdMetRef.current) return;
    const totalElapsed = timeAccumulatedRef.current + (Date.now() - readerStartTimeRef.current);
    if (totalElapsed < 30_000) return;

    if (useStreakStore.getState().hasReadToday()) {
      sessionRecordedRef.current = true;
      return;
    }

    const today = new Date().toISOString().split("T")[0];

    useStreakStore.getState().recordSession({
      date: today,
      durationSeconds: Math.round(totalElapsed / 1000),
      versesRead: verses.map((v) => v.verseNumber),
      bookId: bookData.id,
    });

    sessionRecordedRef.current = true;
  }, [bookData, verses]);

  const tryRecordSessionRef = useRef(tryRecordSession);
  tryRecordSessionRef.current = tryRecordSession;

  // ── Time tracking with AppState awareness ──
  useEffect(() => {
    readerStartTimeRef.current = Date.now();
    sessionRecordedRef.current = false;
    scrollThresholdMetRef.current = false;
    timeAccumulatedRef.current = 0;

    if (useStreakStore.getState().hasReadToday()) {
      sessionRecordedRef.current = true;
    }

    const subscription = AppState.addEventListener("change", (nextState) => {
      if (appStateRef.current === "active" && nextState.match(/inactive|background/)) {
        timeAccumulatedRef.current += Date.now() - readerStartTimeRef.current;
      } else if (appStateRef.current.match(/inactive|background/) && nextState === "active") {
        readerStartTimeRef.current = Date.now();
        if (useStreakStore.getState().hasReadToday()) {
          sessionRecordedRef.current = true;
        }
      }
      appStateRef.current = nextState;
    });

    const interval = setInterval(() => {
      const currentElapsed = timeAccumulatedRef.current + (Date.now() - readerStartTimeRef.current);
      if (currentElapsed >= 30_000) {
        tryRecordSessionRef.current();
      }
    }, 5_000);

    return () => {
      timeAccumulatedRef.current += Date.now() - readerStartTimeRef.current;
      subscription.remove();
      clearInterval(interval);
    };
  }, [decodedBook, chapterNum]);

  // ── Scroll to specific verse using measured paragraph positions ──
  useEffect(() => {
    if (scrollToVerse && verses.length > 0) {
      const timer = setTimeout(() => {
        const y = versePositionsRef.current.get(scrollToVerse);
        if (y !== undefined && scrollRef.current) {
          // Scroll with 60px of context above the verse
          scrollRef.current.scrollTo({
            y: Math.max(0, y + 16 - 60),
            animated: true,
          });
        }
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [scrollToVerse, verses]);

  const handleParagraphLayout = useCallback((paragraphVerses: BibleVerse[], y: number) => {
    for (const v of paragraphVerses) {
      versePositionsRef.current.set(v.verseNumber, y);
    }
  }, []);

  const handleBookSelect = (bookName: string) => {
    router.replace(
      `/reader/${encodeURIComponent(bookName)}/${displayedChapter}` as Href
    );
  };

  const handleChapterSelect = (chapterNumber: number) => {
    router.replace(
      `/reader/${encodeURIComponent(decodedBook)}/${chapterNumber}` as Href
    );
  };

  const handleScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { y: number }; contentSize: { height: number }; layoutMeasurement: { height: number } } }) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const scrollY = contentOffset.y;
      const distanceFromBottom =
        contentSize.height - layoutMeasurement.height - scrollY;

      // ── Track visible chapter ──
      // If we have appended chapters, find which one is at the top of the viewport
      if (allAppendedChapters.length > 0 && chapterPositionsRef.current.size > 0) {
        let visibleCh = chapterNum;
        for (const chNum of allAppendedChapters) {
          const pos = chapterPositionsRef.current.get(chNum);
          if (pos !== undefined && pos <= scrollY + 80) {
            visibleCh = chNum;
          }
        }
        if (visibleCh !== displayedChapterRef.current) {
          setDisplayedChapter(visibleCh);
          displayedChapterRef.current = visibleCh;
        }
      } else if (displayedChapterRef.current !== chapterNum) {
        setDisplayedChapter(chapterNum);
        displayedChapterRef.current = chapterNum;
      }

      // ── Reading progress tracking ──
      if (contentSize.height > 0) {
        const maxScroll = Math.max(1, contentSize.height - layoutMeasurement.height);
        const scrollPercent = scrollY / maxScroll;
        const newProgress = Math.min(100, Math.round(scrollPercent * 100));

        if (progressDebounceRef.current) {
          clearTimeout(progressDebounceRef.current);
        }
        progressDebounceRef.current = setTimeout(() => {
          setProgress(newProgress);
        }, 200);

        if (scrollPercent >= 0.98 && !isChapterCompleteRef.current) {
          isChapterCompleteRef.current = true;
          setIsChapterComplete(true);
          setProgress(100);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }
      }

      // ── Auto-advance logic (existing) ──
      // Trigger when within 200px of bottom and not already loading
      if (distanceFromBottom < 200 && !isLoadingNext && bookData) {
        // Determine which chapter to load next
        const lastLoadedChapter = appendedVerses.size > 0
          ? Math.max(...Array.from(appendedVerses.keys()))
          : chapterNum;

        const nextNum = lastLoadedChapter + 1;

        // Check if there's a next chapter
        if (nextNum > chapters.length) return;
        if (appendedVerses.has(nextNum)) return;

        setIsLoadingNext(true);

        // Small delay so the loading indicator is visible
        loadTimeoutRef.current = setTimeout(() => {
          try {
            const nextVerses = getVerses(bookData.id, nextNum);
            if (nextVerses.length > 0) {
              setAppendedVerses((prev) => {
                const next = new Map(prev);
                next.set(nextNum, nextVerses);
                return next;
              });

              // NOTE: Do NOT update lastReadPosition here.
              // Auto-advance is passive scrolling — the user's actual
              // "continue reading" bookmark should stay on the chapter
              // they intentionally opened, not shift forward as they scroll.
            }
          } catch (e) {
            console.error("Auto-advance load error:", e);
          } finally {
            setIsLoadingNext(false);
            loadTimeoutRef.current = null;
          }
        }, 300);
      }

      // ── Streak: scroll threshold tracking ──
      if (!scrollThresholdMetRef.current && contentSize.height > 0) {
        const maxScroll = Math.max(1, contentSize.height - layoutMeasurement.height);
        const scrollPercent = scrollY / maxScroll;
        if (scrollPercent >= 0.5) {
          scrollThresholdMetRef.current = true;
          tryRecordSessionRef.current();
        }
      }
    },
    [isLoadingNext, bookData, chapterNum, chapters, appendedVerses, allAppendedChapters]
  );

  const handleBack = () => {
    router.back();
  };

  const headerIconColor = isDark ? "#F6F4E9" : "#171409";

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      {/* Header — back arrow + separate book + chapter pickers + font controls + chapter nav */}
      <View className="px-6 pt-4 pb-3 flex-row items-center gap-3">
        <Pressable onPress={handleBack} className="active:opacity-80 p-1">
          <Ionicons name="arrow-back" size={24} color={headerIconColor} />
        </Pressable>

        {/* Book name — tappable */}
        <Pressable
          onPress={() => bookPickerRef.current?.open()}
          className="active:opacity-70 flex-row items-center"
        >
          <Text
            className="text-lg font-serif font-semibold"
            style={{ color: isDark ? "#f6f4e9" : "#171409" }}
            numberOfLines={1}
          >
            {bookData?.name ?? decodedBook}
          </Text>
          <Ionicons
            name="chevron-down"
            size={14}
            color={isDark ? "#a8a28e" : "#6b6548"}
            style={{ marginLeft: 2 }}
          />
        </Pressable>

        <View
          style={{
            width: 1,
            height: 16,
            backgroundColor: isDark ? "#2a2a22" : "#e8e6d8",
            marginHorizontal: 6,
          }}
        />

        {/* Chapter number — tappable */}
        <Pressable
          onPress={() => chapterPickerRef.current?.open()}
          className="active:opacity-70 flex-row items-center"
        >
          <Text
            className="text-base font-sans"
            style={{ color: isDark ? "#a8a28e" : "#6b6548" }}
          >
            {displayedChapter}
          </Text>
          <Ionicons
            name="chevron-down"
            size={14}
            color={isDark ? "#a8a28e" : "#6b6548"}
            style={{ marginLeft: 2 }}
          />
        </Pressable>

        <View style={{ flex: 1 }} />

        {/* Font size controls */}
        <View className="flex-row items-center" style={{ gap: 2 }}>
          <Pressable
            onPress={handleDecreaseFontSize}
            onLongPress={handleResetFontSize}
            className="active:opacity-70 p-1"
          >
            <Ionicons
              name="remove-circle-outline"
              size={18}
              color={isDark ? '#a8a28e' : '#6b6548'}
            />
          </Pressable>
          <Text
            className="text-xs font-sans"
            style={{
              color: isDark ? '#a8a28e' : '#6b6548',
              minWidth: 28,
              textAlign: 'center',
            }}
          >
            {displayFontSize}pt
          </Text>
          <Pressable
            onPress={handleIncreaseFontSize}
            onLongPress={handleResetFontSize}
            className="active:opacity-70 p-1"
          >
            <Ionicons
              name="add-circle-outline"
              size={18}
              color={isDark ? '#a8a28e' : '#6b6548'}
            />
          </Pressable>
        </View>

        {/* Chapter navigation */}
        <ChapterNavigation
          onPrevious={goToPreviousChapter}
          onNext={goToNextChapter}
          hasPrevious={chapterNum > 1}
          hasNext={chapterNum < chapters.length}
        />
      </View>

      {/* Content */}
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator
            color={isDark ? "#FFDE63" : "#8A7000"}
            size="large"
          />
          <Text className="text-text-secondary font-sans mt-3">
            Loading…
          </Text>
        </View>
      ) : !bookData ? (
        <View className="flex-1 items-center justify-center px-8">
          <Ionicons
            name="book-outline"
            size={48}
            color={isDark ? "#2A2A22" : "#E8E6D8"}
          />
          <Text className="text-lg text-text-primary font-serif mt-4 text-center">
            Book not found
          </Text>
          <Text className="text-sm text-text-secondary font-sans mt-1 text-center">
            {`Could not load "${decodedBook}". Try browsing from the Explore tab.`}
          </Text>
        </View>
      ) : (
        <>
          {/* Reading progress */}
          <ReadingProgress progress={progress} isComplete={isChapterComplete} />

          <ScrollView
            ref={scrollRef}
            className="flex-1 px-6"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 48 }}
            onScroll={handleScroll}
            scrollEventThrottle={400}
            onTouchStart={(e) => {
              touchStartRef.current = {
                x: e.nativeEvent.pageX,
                y: e.nativeEvent.pageY,
              };
            }}
            onTouchEnd={(e) => {
              const dx = e.nativeEvent.pageX - touchStartRef.current.x;
              const dy = e.nativeEvent.pageY - touchStartRef.current.y;
              if (Math.abs(dx) > 80 && Math.abs(dy) < 40) {
                if (dx < 0) {
                  goToNextChapter();
                } else {
                  goToPreviousChapter();
                }
              }
            }}
          >
            <View className="py-4">
              <ContinuousVerseText
                verses={verses}
                highlightedVerseNumber={scrollToVerse}
                bookName={bookData?.name ?? decodedBook}
                chapterNumber={chapterNum}
                onVerseLongPress={handleVerseLongPress}
                onParagraphLayout={handleParagraphLayout}
              />

              {/* End of main chapter divider */}
              {verses.length > 0 && (
                <View className="py-8 items-center">
                  <Text className="text-xs text-text-secondary font-sans">
                    End of Chapter {chapterNum}
                  </Text>
                  {chapterNum < chapters.length ? (
                    <Pressable onPress={goToNextChapter} className="mt-2">
                      <Text
                        className="text-sm font-sans"
                        style={{ color: isDark ? '#FFDE63' : '#8A7000' }}
                      >
                        Continue to Chapter {chapterNum + 1} →
                      </Text>
                    </Pressable>
                  ) : nextBookInfo ? (
                    <Pressable
                      onPress={() =>
                        router.replace(
                          `/reader/${encodeURIComponent(nextBookInfo.name)}/1` as Href
                        )
                      }
                      className="mt-2"
                    >
                      <Text
                        className="text-sm font-sans"
                        style={{ color: isDark ? '#FFDE63' : '#8A7000' }}
                      >
                        Next: {nextBookInfo.name} →
                      </Text>
                    </Pressable>
                  ) : (
                    <Text className="text-xs text-text-secondary font-sans mt-2">
                      End of {bookData?.name}
                    </Text>
                  )}
                </View>
              )}

              {/* Appended chapters */}
              {allAppendedChapters.map((chNum) => {
                const chVerses = appendedVerses.get(chNum) ?? [];
                return (
                  <View
                    key={`chapter-${chNum}`}
                    className="mt-8 mb-4"
                    onLayout={(event) => {
                      const { y } = event.nativeEvent.layout;
                      chapterPositionsRef.current.set(chNum, y);
                    }}
                  >
                    <View
                      className="mb-4"
                      style={{
                        borderTopWidth: 1,
                        borderTopColor: isDark ? "#2a2a22" : "#e8e6d8",
                        paddingTop: 16,
                      }}
                    >
                      <Text
                        className="text-sm font-sans font-semibold"
                        style={{ color: isDark ? "#a8a28e" : "#6b6548" }}
                      >
                        {bookData?.name} {chNum}
                      </Text>
                    </View>
                    <ContinuousVerseText
                      verses={chVerses}
                      bookName={bookData?.name ?? decodedBook}
                      chapterNumber={chNum}
                      onVerseLongPress={handleVerseLongPress}
                    />

                    {/* End of appended chapter divider */}
                    <View className="py-8 items-center">
                      <Text className="text-xs text-text-secondary font-sans">
                        End of Chapter {chNum}
                      </Text>
                      {chNum < chapters.length ? (
                        <Pressable
                          onPress={() =>
                            router.replace(
                              `/reader/${encodeURIComponent(decodedBook)}/${chNum + 1}` as Href
                            )
                          }
                          className="mt-2"
                        >
                          <Text
                            className="text-sm font-sans"
                            style={{ color: isDark ? '#FFDE63' : '#8A7000' }}
                          >
                            Continue to Chapter {chNum + 1} →
                          </Text>
                        </Pressable>
                      ) : nextBookInfo ? (
                        <Pressable
                          onPress={() =>
                            router.replace(
                              `/reader/${encodeURIComponent(nextBookInfo.name)}/1` as Href
                            )
                          }
                          className="mt-2"
                        >
                          <Text
                            className="text-sm font-sans"
                            style={{ color: isDark ? '#FFDE63' : '#8A7000' }}
                          >
                            Next: {nextBookInfo.name} →
                          </Text>
                        </Pressable>
                      ) : (
                        <Text className="text-xs text-text-secondary font-sans mt-2">
                          End of {bookData?.name}
                        </Text>
                      )}
                    </View>
                  </View>
                );
              })}

              {/* Loading indicator */}
              {isLoadingNext && (
                <View className="py-6 items-center">
                  <ActivityIndicator
                    color={isDark ? "#FFDE63" : "#8A7000"}
                    size="small"
                  />
                  <Text
                    className="text-xs font-sans mt-2"
                    style={{ color: isDark ? "#a8a28e" : "#6b6548" }}
                  >
                    Loading next chapter…
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>

          <BookPicker
            ref={bookPickerRef}
            currentBook={bookData?.name ?? decodedBook}
            onSelect={handleBookSelect}
          />
          <ChapterPicker
            ref={chapterPickerRef}
            bookId={bookData?.id ?? 0}
            bookName={bookData?.name ?? decodedBook}
            currentChapter={displayedChapter}
            onSelect={handleChapterSelect}
          />
          {showInContextMenu && (
            <VerseContextMenu
              ref={verseMenuRef}
              onOpenChat={handleOpenChat}
              onExplain={handleExplain}
            />
          )}
        </>
      )}
    </View>
  );
}
