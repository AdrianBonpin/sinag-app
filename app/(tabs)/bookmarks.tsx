import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { useMemo } from 'react';
import {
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
import type { Bookmark } from '@/src/types/bookmark';

export default function BookmarksScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();

  const bookmarks = useBookmarksStore((s) => s.bookmarks);
  const collections = useBookmarksStore((s) => s.collections);
  const removeBookmark = useBookmarksStore((s) => s.removeBookmark);

  const handleBookmarkPress = (bookmark: Bookmark) => {
    router.push(
      `/reader/${encodeURIComponent(bookmark.bookName)}/${bookmark.chapterNumber}?scrollTo=${bookmark.verseNumber}` as Href
    );
  };

  const handleDeleteBookmark = (id: string) => {
    removeBookmark(id);
  };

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
                    router.push(`/bookmarks/collection/${item.id}` as Href);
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
