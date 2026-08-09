import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { useSettingsStore } from "@/src/stores/settingsStore";
import type { ThemeMode } from "@/src/types/settings";

const THEME_OPTIONS: {
  id: ThemeMode;
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    id: "system",
    label: "System",
    description: "Follows your device setting",
    icon: "phone-portrait-outline",
  },
  {
    id: "light",
    label: "Light",
    description: "Clean and crisp",
    icon: "sunny-outline",
  },
  {
    id: "sepia",
    label: "Sepia",
    description: "Warm and easy on the eyes",
    icon: "book-outline",
  },
  {
    id: "dark",
    label: "Dark",
    description: "Easy reading at night",
    icon: "moon-outline",
  },
];

export function ThemeSection() {
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  const iconColor = isDark ? "#A8A28E" : "#6B6548";
  const selectedIconColor = isDark ? "#D4A017" : "#8A7000";

  return (
    <View className="px-6 mt-6">
      <Text className="text-lg text-text-primary font-sans font-semibold mb-4">
        Theme
      </Text>
      <View className="bg-surface border border-border rounded-2xl overflow-hidden">
        {THEME_OPTIONS.map((option, index) => {
          const isSelected = theme === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => setTheme(option.id)}
              className={`flex-row items-center px-4 py-3.5 active:opacity-80 ${
                index !== THEME_OPTIONS.length - 1
                  ? "border-b border-border"
                  : ""
              }`}
            >
              <View
                className={`w-9 h-9 rounded-xl items-center justify-center mr-3 ${
                  isSelected ? "bg-primary/15" : "bg-bg"
                }`}
              >
                <Ionicons
                  name={option.icon}
                  size={18}
                  color={isSelected ? selectedIconColor : iconColor}
                />
              </View>
              <View className="flex-1">
                <Text className="text-base font-sans font-semibold text-text-primary">
                  {option.label}
                </Text>
                <Text className="text-sm text-text-secondary font-sans mt-0.5">
                  {option.description}
                </Text>
              </View>
              {isSelected && (
                <Ionicons
                  name="checkmark"
                  size={20}
                  color={selectedIconColor}
                />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
