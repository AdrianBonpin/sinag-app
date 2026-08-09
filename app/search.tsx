import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import SearchResults from "@/components/search/SearchResults";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { searchBible } from "@/src/services/searchService";
import type { SearchResult } from "@/src/types/bible";

export default function SearchScreen() {
  const { q: initialQuery } = useLocalSearchParams<{ q?: string }>();
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const insets = useSafeAreaInsets();

  const [query, setQuery] = useState(initialQuery ?? "");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const searchInputRef = useRef<TextInput>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performSearch = useCallback((text: string) => {
    setIsLoading(true);
    const trimmed = text.trim();

    if (!trimmed) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    try {
      const response = searchBible({ query: trimmed, limit: 50 });
      setResults(response.results);
    } catch (e) {
      console.error("Search error:", e);
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleChangeText = useCallback(
    (text: string) => {
      setQuery(text);

      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }

      if (!text.trim()) {
        setResults([]);
        setIsLoading(false);
        return;
      }

      debounceTimer.current = setTimeout(() => {
        performSearch(text);
      }, 300);
    },
    [performSearch]
  );

  const handleClear = useCallback(() => {
    setQuery("");
    setResults([]);
    searchInputRef.current?.focus();
  }, []);

  // Immediately search if coming from home screen with a query
  useEffect(() => {
    if (initialQuery?.trim()) {
      performSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  const mutedIconColor = isDark ? "#A8A28E" : "#6B6548";
  const iconColor = isDark ? "#F6F4E9" : "#171409";

  const handleBack = () => {
    router.back();
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      {/* Header */}
      <View className="px-6 pt-4 pb-3 flex-row items-center gap-3">
        {/* Back button */}
        <Pressable onPress={handleBack} className="active:opacity-80 p-1">
          <Ionicons name="arrow-back" size={24} color={iconColor} />
        </Pressable>

        <View 
          className="flex-1 flex-row items-center px-4 py-2.5 rounded-2xl"
          style={{
            backgroundColor: isDark ? "#1A1A14" : "#FFFFFF",
            borderWidth: 1,
            borderColor: isDark
              ? "rgba(255,255,255,0.08)"
              : "rgba(0,0,0,0.06)",
          }}
        >
          <Ionicons
            name="search"
            size={18}
            color={mutedIconColor}
          />
          <TextInput
            ref={searchInputRef}
            className="flex-1 text-base text-text-primary font-sans ml-2"
            placeholder="Search verses or a reference…"
            placeholderTextColor={mutedIconColor}
            returnKeyType="search"
            autoFocus
            value={query}
            onChangeText={handleChangeText}
            onSubmitEditing={() => performSearch(query)}
            clearButtonMode="never"
          />
          {query.length > 0 && (
            <Pressable onPress={handleClear} className="p-1">
              <Ionicons
                name="close-circle"
                size={20}
                color={mutedIconColor}
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Results or placeholder */}
      <View className="flex-1 px-6">
        {!query.trim() ? (
          <View className="flex-1 items-center justify-center">
            <Ionicons
              name="search"
              size={56}
              color={isDark ? "#2A2A22" : "#E8E6D8"}
            />
            <Text className="text-lg text-text-primary font-serif mt-4">
              Search the Bible
            </Text>
            <Text className="text-sm text-text-secondary font-sans mt-1 text-center">
              Enter a keyword, phrase, or reference{"\n"}like “love” or “John 3:16”
            </Text>
          </View>
        ) : (
          <SearchResults
            results={results}
            query={query}
            isLoading={isLoading}
          />
        )}
      </View>
    </View>
  );
}
