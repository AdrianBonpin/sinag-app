import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface ChatHeaderProps {
  onBack: () => void;
  onReset: () => void;
}

export function ChatHeader({ onBack, onReset }: ChatHeaderProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const iconColor = isDark ? '#A8A28E' : '#8B7D5B';

  const separatorColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';

  return (
    <View>
      <View className="flex-row items-center justify-between px-4 py-3">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={onBack} className="active:opacity-70 p-1">
            <Ionicons name="arrow-back" size={22} color={iconColor} />
          </Pressable>
          <View>
            <Text className="text-[17px] text-text-primary font-serif">Aliw</Text>
            <Text className="text-[11px] text-text-secondary font-sans">
              Bible Companion
            </Text>
          </View>
        </View>
        <Pressable onPress={onReset} className="active:opacity-70 p-2">
          <Ionicons name="refresh-outline" size={20} color={iconColor} />
        </Pressable>
      </View>
      {/* Separator line */}
      <View
        style={{
          height: 1,
          backgroundColor: separatorColor,
          marginHorizontal: 0,
        }}
      />
    </View>
  );
}
