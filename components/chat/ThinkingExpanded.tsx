import { Pressable, Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
} from 'react-native-reanimated';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface ThinkingExpandedProps {
  thinkingText: string;
  onCollapse: () => void;
}

/**
 * Full thinking text displayed when user taps "Show thinking".
 * Animates height in with a timing transition.
 */
export function ThinkingExpanded({ thinkingText, onCollapse }: ThinkingExpandedProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const height = useSharedValue(0);
  const opacity = useSharedValue(0);
  const chevronRotation = useSharedValue(0);

  // Animate in
  height.value = withTiming(1, { duration: 300 });
  opacity.value = withTiming(1, { duration: 250 });
  chevronRotation.value = withSpring(180, { damping: 15, stiffness: 150 });

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scaleY: height.value }],
  }));

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRotation.value}deg` }],
  }));

  return (
    <Animated.View style={containerStyle}>
      <View
        style={{
          backgroundColor: isDark ? 'rgba(168,162,142,0.06)' : 'rgba(139,125,91,0.06)',
          borderRadius: 10,
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderWidth: 1,
          borderColor: isDark ? 'rgba(168,162,142,0.14)' : 'rgba(139,125,91,0.12)',
        }}
      >
        {/* Header row */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
          <Text style={{ fontSize: 11, color: '#A8A28E' }}>💭</Text>
          <Text
            style={{
              fontSize: 11,
              color: '#A8A28E',
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              fontWeight: '600',
            }}
          >
            Thinking
          </Text>
        </View>

        {/* Thinking text */}
        <Text
          style={{
            fontSize: 13,
            lineHeight: 20,
            color: isDark ? '#A8A28E' : '#8B7D5B',
            opacity: 0.6,
          }}
        >
          {thinkingText}
        </Text>
      </View>

      {/* Hide thinking chip */}
      <Pressable
        onPress={onCollapse}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 10,
          paddingVertical: 4,
          backgroundColor: isDark ? 'rgba(168,162,142,0.08)' : 'rgba(139,125,91,0.06)',
          borderRadius: 12,
          alignSelf: 'flex-start',
          marginTop: 4,
        }}
      >
        <Text style={{ fontSize: 12, color: isDark ? '#A8A28E' : '#8B7D5B' }}>
          Hide thinking
        </Text>
        <Animated.Text style={[{ fontSize: 10, color: '#C8C0B0' }, chevronStyle]}>
          ▴
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
}
