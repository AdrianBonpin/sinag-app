import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useColorScheme } from '@/hooks/use-color-scheme';

interface ChapterNavigationProps {
  onPrevious: () => void;
  onNext: () => void;
  hasPrevious: boolean;
  hasNext: boolean;
}

export default function ChapterNavigation({
  onPrevious,
  onNext,
  hasPrevious,
  hasNext,
}: ChapterNavigationProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const activeColor = isDark ? '#F6F4E9' : '#171409';
  const inactiveColor = isDark ? 'rgba(168, 162, 142, 0.3)' : 'rgba(107, 101, 72, 0.3)';

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        onPress={onPrevious}
        disabled={!hasPrevious}
        className="active:opacity-70 p-1"
        style={{ opacity: hasPrevious ? 1 : 0.4 }}
      >
        <Ionicons
          name="chevron-back"
          size={20}
          color={hasPrevious ? activeColor : inactiveColor}
        />
      </Pressable>
      <Pressable
        onPress={onNext}
        disabled={!hasNext}
        className="active:opacity-70 p-1"
        style={{ opacity: hasNext ? 1 : 0.4 }}
      >
        <Ionicons
          name="chevron-forward"
          size={20}
          color={hasNext ? activeColor : inactiveColor}
        />
      </Pressable>
    </View>
  );
}
