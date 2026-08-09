import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { GlassSurface } from '@/components/glass-surface';
import type { Bookmark } from '@/src/types/bookmark';

interface BookmarkCardProps {
  bookmark: Bookmark;
  onPress: (bookmark: Bookmark) => void;
  onDelete: (id: string) => void;
}

export default function BookmarkCard({ bookmark, onPress, onDelete }: BookmarkCardProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const secondaryColor = isDark ? '#A8A28E' : '#6B6548';
  const dangerColor = '#E53E3E';

  return (
    <Pressable onPress={() => onPress(bookmark)} className="active:opacity-90">
      <GlassSurface variant="panel" className="p-4 flex-row items-start gap-3">
        <View className="flex-1">
          <Text
            className="text-base text-text-primary font-serif leading-[1.6]"
            numberOfLines={3}
          >
            {bookmark.text}
          </Text>
          <Text className="text-sm text-text-secondary font-sans mt-1">
            {bookmark.reference}
          </Text>
        </View>
        <Pressable
          onPress={() => onDelete(bookmark.id)}
          hitSlop={8}
          className="p-1"
        >
          <Ionicons name="trash-outline" size={18} color={dangerColor} />
        </Pressable>
      </GlassSurface>
    </Pressable>
  );
}
