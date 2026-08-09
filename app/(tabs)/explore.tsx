import { Ionicons } from "@expo/vector-icons";
import { Href, router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SectionList,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ContinueReadingCard from "@/components/explore/ContinueReadingCard";
import TestamentTabs, {
  type TestamentFilter,
} from "@/components/explore/TestamentTabs";
import { GlassSurface } from "@/components/glass-surface";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { getBooks, initBibleDatabase } from "@/src/services/bibleDatabase";
import { useStreakStore } from "@/src/stores/streakStore";
import { useTranslationStore } from "@/src/stores/translationStore";
import type { BibleBook } from "@/src/types/bible";

interface Section {
  title: string;
  data: BibleBook[];
}

const OT_CATEGORY_ORDER = [
  "Law",
  "History",
  "Poetry/Wisdom",
  "Major Prophets",
  "Minor Prophets",
];

const NT_CATEGORY_ORDER = [
  "Gospels",
  "History",
  "Pauline Epistles",
  "General Epistles",
  "Apocalyptic",
];

export default function BibleScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const insets = useSafeAreaInsets();

  const [books, setBooks] = useState<BibleBook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<TestamentFilter>("all");

  const lastReadPosition = useStreakStore((s) => s.lastReadPosition);

  useEffect(() => {
    const loadBooks = async () => {
      try {
        const allBooks = getBooks();
        setBooks(allBooks);
      } catch (e) {
        if (e instanceof Error && e.message.includes("not initialized")) {
          try {
            const translation = useTranslationStore.getState().activeId;
            if (translation) {
              await initBibleDatabase(translation);
              const allBooks = getBooks();
              setBooks(allBooks);
              return;
            }
          } catch {
            // retry failed silently
          }
        }
        setBooks([]);
      } finally {
        setIsLoading(false);
      }
    };
    loadBooks();
  }, []);

  const sections: Section[] = useMemo(() => {
    const filteredBooks =
      filter === "all" ? books : books.filter((b) => b.testament === filter);

    const grouped: Record<string, BibleBook[]> = {};
    for (const book of filteredBooks) {
      if (!grouped[book.category]) grouped[book.category] = [];
      grouped[book.category].push(book);
    }

    const result: Section[] = [];

    for (const cat of OT_CATEGORY_ORDER) {
      const catBooks = grouped[cat]?.filter((b) => b.testament === "OT");
      if (catBooks?.length) {
        result.push({
          title: filter === "all" ? `Old Testament — ${cat}` : cat,
          data: catBooks,
        });
      }
    }

    for (const cat of NT_CATEGORY_ORDER) {
      const catBooks = grouped[cat]?.filter((b) => b.testament === "NT");
      if (catBooks?.length) {
        result.push({
          title: filter === "all" ? `New Testament — ${cat}` : cat,
          data: catBooks,
        });
      }
    }

    return result;
  }, [books, filter]);

  const renderItem = ({ item }: { item: BibleBook }) => {
    const isCurrentlyReading = lastReadPosition?.bookName === item.name;

    return (
      <Pressable
        onPress={() => router.push(`/reader/${item.name}/1` as Href)}
        className="active:opacity-80"
      >
        <GlassSurface
          variant="panel"
          className="p-4 flex-row items-center gap-3"
          style={{
            borderLeftWidth: isCurrentlyReading ? 3 : 0,
            borderLeftColor: "#FFDE63",
          }}
        >
          <View className="flex-1">
            <Text className="text-base text-text-primary font-sans font-semibold">
              {item.name}
            </Text>
            <View className="flex-row items-center gap-2 mt-0.5">
              <Text className="text-xs text-text-secondary font-sans">
                {item.category}
              </Text>
              <View
                className="w-1 h-1 rounded-full"
                style={{
                  backgroundColor: isDark ? "#2A2A22" : "#E8E6D8",
                }}
              />
              <Text className="text-xs text-text-secondary font-sans">
                {item.chapterCount ?? "?"} chapters
              </Text>
            </View>
          </View>
        </GlassSurface>
      </Pressable>
    );
  };

  const renderSectionHeader = ({ section }: { section: Section }) => (
    <Text className="text-sm text-text-secondary font-sans font-semibold uppercase tracking-[1px] mt-6 mb-3 px-1">
      {section.title}
    </Text>
  );

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      <View className="px-6 pt-4 pb-2 flex-row items-center gap-3">
        <Text className="text-2xl text-text-primary font-serif">Browse</Text>
      </View>
      <View className="px-6 pb-2">
        <Text className="text-lg text-text-secondary font-sans mt-0.5">
          All books of the Bible
        </Text>
      </View>

      {/* Search Bar */}
      <View className="px-6 mt-3">
        <Pressable
          onPress={() => router.push("/search" as Href)}
          className="active:opacity-80"
        >
          <GlassSurface
            variant="chrome"
            className="flex-row items-center px-4 py-3 gap-2"
          >
            <Ionicons
              name="search"
              size={18}
              color={isDark ? "#A8A28E" : "#6B6548"}
            />
            <Text className="flex-1 text-base text-text-secondary font-sans">
              Search books, chapters, verses...
            </Text>
          </GlassSurface>
        </Pressable>
      </View>

      {/* Continue Reading Card */}
      {lastReadPosition && (
        <View className="px-6 mt-4">
          <ContinueReadingCard
            bookName={lastReadPosition.bookName}
            chapterNumber={lastReadPosition.chapterNumber}
            onPress={() =>
              router.push(
                `/reader/${encodeURIComponent(lastReadPosition.bookName)}/${lastReadPosition.chapterNumber}` as Href,
              )
            }
          />
        </View>
      )}

      {/* Testament Tabs */}
      <View className="mt-4">
        <TestamentTabs activeFilter={filter} onFilterChange={setFilter} />
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={isDark ? "#FFDE63" : "#8A7000"} />
          <Text className="text-text-secondary font-sans mt-3">
            Loading books…
          </Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.name}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingBottom: 32,
            gap: 10,
          }}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
        />
      )}
    </View>
  );
}
