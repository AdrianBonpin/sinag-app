import { Ionicons } from "@expo/vector-icons";
import { Href, router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import { GlassSurface } from "@/components/glass-surface";
import { useColorScheme } from "@/hooks/use-color-scheme";
import type { SearchResult } from "@/src/types/bible";

interface SearchResultsProps {
  results: SearchResult[];
  query: string;
  isLoading: boolean;
}

function HighlightedText({ text }: { text: string }) {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  const parts = useMemo(() => {
    const segments: { text: string; bold: boolean }[] = [];
    const regex = /\*\*(.*?)\*\*/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        segments.push({
          text: text.slice(lastIndex, match.index),
          bold: false,
        });
      }
      segments.push({ text: match[1], bold: true });
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      segments.push({ text: text.slice(lastIndex), bold: false });
    }

    return segments;
  }, [text]);

  return (
    <Text className="text-base text-text-primary font-sans leading-relaxed">
      {parts.map((part, i) => (
        <Text
          key={i}
          style={{
            fontWeight: part.bold ? "700" : "400",
            color: isDark ? "#FFDE63" : "#8A7000",
          }}
        >
          {part.text}
        </Text>
      ))}
    </Text>
  );
}

export default function SearchResults({
  results,
  query,
  isLoading,
}: SearchResultsProps) {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator color={isDark ? "#FFDE63" : "#8A7000"} />
        <Text className="text-text-secondary font-sans mt-3">Searching…</Text>
      </View>
    );
  }

  if (query.trim() && results.length === 0) {
    return (
      <View className="flex-1 items-center justify-center px-8">
        <Ionicons
          name="search-outline"
          size={48}
          color={isDark ? "#2A2A22" : "#E8E6D8"}
        />
        <Text className="text-lg text-text-primary font-serif mt-4 text-center">
          No results found
        </Text>
        <Text className="text-sm text-text-secondary font-sans mt-1 text-center">
          Try a different keyword or reference like “John 3:16”
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      <View style={{ gap: 10 }}>
        {results.map((result) => (
          <Pressable
            key={result.verse.id}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push(
                `/reader/${result.bookName}/${result.chapterNumber}?scrollTo=${result.verse.verseNumber}` as Href
              );
            }}
            className="active:opacity-80"
          >
            <GlassSurface variant="panel" className="p-4">
              <Text className="text-sm font-sans font-semibold text-text-secondary mb-1.5">
                {result.bookName} {result.chapterNumber}:{result.verse.verseNumber}
              </Text>
              <HighlightedText text={result.highlightedText} />
            </GlassSurface>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
