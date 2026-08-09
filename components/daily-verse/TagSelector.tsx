import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Sparkles,
  Sunrise,
  HeartHandshake,
  Smile,
  BookOpen,
  Anchor,
  Heart,
  Sword,
  CloudRain,
  Music,
  Sprout,
} from 'lucide-react-native';

import { VERSE_TAGS, type VerseTagId } from '@/src/types/verseTag';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface TagSelectorProps {
  activeTag: VerseTagId;
  onTagSelect: (tag: VerseTagId) => void;
}

const TAG_ICONS: Record<
  VerseTagId,
  React.ComponentType<{ size: number; color: string }>
> = {
  all: Sparkles,
  hope: Sunrise,
  comfort: HeartHandshake,
  joy: Smile,
  wisdom: BookOpen,
  faith: Anchor,
  love: Heart,
  strength: Sword,
  sorrow: CloudRain,
  praise: Music,
  redemption: Sprout,
};

export default function TagSelector({
  activeTag,
  onTagSelect,
}: TagSelectorProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const selectedIconColor = isDark ? '#8A7000' : '#D4A017';

  const chips = [
    { id: 'all' as VerseTagId, label: 'All' },
    ...VERSE_TAGS.map((t) => ({ id: t.id as VerseTagId, label: t.label })),
  ];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 6, paddingVertical: 2 }}
      className="mb-3"
    >
      {chips.map((chip) => {
        const isActive = activeTag === chip.id;
        const IconComponent = TAG_ICONS[chip.id];

        return (
          <Pressable
            key={chip.id}
            onPress={() => onTagSelect(chip.id)}
            className="active:opacity-80"
          >
            <View
              className={`flex-row items-center px-3 py-1.5 rounded-full border ${
                isActive
                  ? 'bg-primary/15 border-primary'
                  : 'bg-surface border-border'
              }`}
            >
              <View
                className={`w-6 h-6 rounded-lg items-center justify-center mr-1.5 ${
                  isActive ? 'bg-primary/25' : 'bg-border/60'
                }`}
              >
                {IconComponent && (
                  <IconComponent
                    size={14}
                    color={
                      isActive
                        ? isDark
                          ? '#0F0F0B'
                          : '#171409'
                        : isDark
                          ? '#A8A28E'
                          : '#6B6548'
                    }
                  />
                )}
              </View>
              <Text
                className={`font-sans text-xs font-semibold ${
                  isActive ? 'text-text-primary' : 'text-text-secondary'
                }`}
              >
                {chip.label}
              </Text>
              {isActive && (
                <Ionicons
                  name="checkmark-circle"
                  size={14}
                  color={selectedIconColor}
                  style={{ marginLeft: 4 }}
                />
              )}
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
