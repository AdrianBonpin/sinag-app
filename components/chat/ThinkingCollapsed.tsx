import { Pressable, Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface ThinkingCollapsedProps {
  onPress: () => void;
}

/**
 * Tappable "💭 Show thinking" chip shown after </think>.
 * Scales in with a spring animation on mount.
 */
export function ThinkingCollapsed({ onPress }: ThinkingCollapsedProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const scale = useSharedValue(0.8);
  const opacity = useSharedValue(0);

  // Spring in on mount
  scale.value = withSpring(1, { damping: 15, stiffness: 150 });
  opacity.value = withSpring(1, { damping: 15, stiffness: 150 });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 10,
          paddingVertical: 4,
          backgroundColor: isDark ? 'rgba(212,160,23,0.08)' : 'rgba(139,125,91,0.08)',
          borderRadius: 12,
          alignSelf: 'flex-start',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(212,160,23,0.12)' : 'rgba(139,125,91,0.10)',
        }}
      >
        <Text style={{ fontSize: 11, color: '#A8A28E' }}>💭</Text>
        <Text style={{ fontSize: 12, color: isDark ? '#A8A28E' : '#8B7D5B' }}>
          Show thinking
        </Text>
        <Text style={{ fontSize: 10, color: '#C8C0B0' }}>▾</Text>
      </Pressable>
    </Animated.View>
  );
}
