import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass-surface";
import { useColorScheme } from "@/hooks/use-color-scheme";

interface ContinueReadingCardProps {
  bookName: string;
  chapterNumber: number;
  onPress: () => void;
}

export default function ContinueReadingCard({
  bookName,
  chapterNumber,
  onPress,
}: ContinueReadingCardProps) {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  return (
    <Pressable onPress={onPress} className="active:opacity-90">
      <GlassSurface variant="panel" className="p-4 flex-row items-center gap-3">
        <View className="flex-1">
          <Text className="text-sm text-text-secondary font-sans">
            Continue Reading
          </Text>
          <Text className="text-base text-text-primary font-sans font-semibold mt-0.5">
            {bookName} {chapterNumber}:1
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={18}
          color={isDark ? "#A8A28E" : "#6B6548"}
        />
      </GlassSurface>
    </Pressable>
  );
}
