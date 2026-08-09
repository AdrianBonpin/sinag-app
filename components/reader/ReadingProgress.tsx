import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useColorScheme } from '@/hooks/use-color-scheme';

interface ReadingProgressProps {
  progress: number;
  isComplete?: boolean;
}

export default function ReadingProgress({ progress, isComplete }: ReadingProgressProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const clampedProgress = Math.min(100, Math.max(0, progress));
  const barColor = isDark ? '#FFDE63' : '#8A7000';
  const bgColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)';
  const textColor = isDark ? '#FFDE63' : '#8A7000';

  return (
    <View style={{ width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, height: 2, backgroundColor: bgColor }}>
          <View
            style={{
              width: `${clampedProgress}%`,
              height: 2,
              backgroundColor: barColor,
            }}
          />
        </View>
        {isComplete && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 6 }}>
            <Text style={{ fontSize: 10, color: textColor, fontFamily: 'Cabin' }}>
              Chapter
            </Text>
            <Ionicons
              name="checkmark"
              size={10}
              color={textColor}
              style={{ marginLeft: 2 }}
            />
          </View>
        )}
      </View>
    </View>
  );
}
