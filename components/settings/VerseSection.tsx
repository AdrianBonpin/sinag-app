import { Pressable, Text, View } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/src/stores/settingsStore';
import type { VerseRotationMode } from '@/src/types/settings';

export function VerseSection() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const verseRotationMode = useSettingsStore((s) => s.verseRotationMode);
  const setVerseRotationMode = useSettingsStore((s) => s.setVerseRotationMode);

  const options: { value: VerseRotationMode; label: string; description: string }[] = [
    { value: 'hourly', label: 'Hourly', description: 'New verse every hour' },
    { value: 'daily', label: 'Daily', description: 'New verse each day at midnight' },
  ];

  return (
    <View className="px-6 mt-6">
      <Text className="text-lg text-text-primary font-sans font-semibold mb-4">
        Verse Rotation
      </Text>
      <View className="bg-surface border border-border rounded-2xl overflow-hidden">
        {options.map((option, index) => {
          const isSelected = verseRotationMode === option.value;
          const isLast = index === options.length - 1;
          return (
            <Pressable
              key={option.value}
              onPress={() => setVerseRotationMode(option.value)}
              className="flex-row items-center px-4 py-3.5 active:opacity-80"
              style={isLast ? undefined : { borderBottomWidth: 1, borderBottomColor: isDark ? '#2A2A22' : '#E8E6D8' }}
            >
              <View className="flex-1">
                <Text className="text-base font-sans font-semibold text-text-primary">
                  {option.label}
                </Text>
                <Text className="text-sm text-text-secondary font-sans mt-0.5">
                  {option.description}
                </Text>
              </View>
              <View
                className="w-5 h-5 rounded-full items-center justify-center"
                style={{
                  backgroundColor: isSelected
                    ? isDark ? '#D4A017' : '#FFDE63'
                    : 'transparent',
                  borderWidth: isSelected ? 0 : 1,
                  borderColor: isDark ? '#2A2A22' : '#E8E6D8',
                }}
              >
                {isSelected && (
                  <View
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: isDark ? '#0F0F0B' : '#171409' }}
                  />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
