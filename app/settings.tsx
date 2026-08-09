import { ScrollView, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemeSection } from "@/components/settings/ThemeSection";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { BibleSection } from "@/components/settings/BibleSection";
import { VerseSection } from "@/components/settings/VerseSection";
import { AISection } from "@/components/settings/AISection";
import { DataSection } from "@/components/settings/DataSection";

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const iconColor = isDark ? "#F6F4E9" : "#171409";

  const handleBack = () => {
    router.back();
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      {/* Header */}
      <View className="px-6 pt-4 pb-2 flex-row items-center gap-3">
        <Pressable onPress={handleBack} className="active:opacity-80 p-1">
          <Ionicons name="arrow-back" size={24} color={iconColor} />
        </Pressable>
        <Text className="text-2xl text-text-primary font-serif">Settings</Text>
      </View>

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
      >
        <ThemeSection />
        <BibleSection />
        <VerseSection />
        <AISection />
        <DataSection />
        <View className="h-8" />
      </ScrollView>
    </View>
  );
}
