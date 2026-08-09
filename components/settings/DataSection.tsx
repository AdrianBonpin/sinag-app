import { Alert, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { useTranslationStore } from "@/src/stores/translationStore";
import { useVerseStore } from "@/src/stores/verseStore";
import { getRandomVerse, initBibleDatabase } from "@/src/services/bibleDatabase";
import { clearAllAppData } from "@/src/services/dataClear";

export function DataSection() {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  const handleRefreshVerse = async () => {
    try {
      const translation = useTranslationStore.getState().activeId;
      await initBibleDatabase(translation);
      const result = getRandomVerse();
      useVerseStore.getState().setVerse(result.verse, result.bookName, result.chapterNumber);
      Alert.alert("Verse Refreshed", "A new verse of the day has been selected.");
    } catch {
      Alert.alert("Error", "Failed to refresh the verse. Please try again.");
    }
  };

  const handleClearAllData = () => {
    Alert.alert(
      "Clear All Data",
      "This will erase all your data including bookmarks, reading history, streaks, AI conversations, downloaded models, and settings. This cannot be undone.\n\nYou will be taken back to the setup screen.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear All",
          style: "destructive",
          onPress: async () => {
            await clearAllAppData();
          },
        },
      ]
    );
  };

  return (
    <View className="px-6 mt-6">
      <Text className="text-lg text-text-primary font-sans font-semibold mb-4">
        Data
      </Text>
      <View className="bg-surface border border-border rounded-2xl overflow-hidden">
        <Pressable
          onPress={handleRefreshVerse}
          className="flex-row items-center px-4 py-3.5 border-b border-border active:opacity-80"
        >
          <View className="w-9 h-9 rounded-xl items-center justify-center mr-3 bg-bg">
            <Ionicons
              name="refresh-outline"
              size={18}
              color={isDark ? "#A8A28E" : "#6B6548"}
            />
          </View>
          <View className="flex-1">
            <Text className="text-base font-sans font-semibold text-text-primary">
              New Verse
            </Text>
            <Text className="text-sm text-text-secondary font-sans mt-0.5">
              Generate a new verse selection
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={isDark ? "#A8A28E" : "#6B6548"}
          />
        </Pressable>

        <Pressable
          onPress={handleClearAllData}
          className="flex-row items-center px-4 py-3.5 active:opacity-80"
        >
          <View
            className="w-9 h-9 rounded-xl items-center justify-center mr-3"
            style={{
              backgroundColor: isDark ? "rgba(183,28,28,0.25)" : "#ffebee",
            }}
          >
            <Ionicons
              name="trash-outline"
              size={18}
              color={isDark ? "#ef5350" : "#c62828"}
            />
          </View>
          <View className="flex-1">
            <Text
              className="text-base font-sans font-semibold"
              style={{ color: isDark ? "#ef5350" : "#c62828" }}
            >
              Clear All Data
            </Text>
            <Text className="text-sm text-text-secondary font-sans mt-0.5">
              Erase all app data and start fresh
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={isDark ? "#A8A28E" : "#6B6548"}
          />
        </Pressable>
      </View>
    </View>
  );
}
