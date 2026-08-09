import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface ThinkingBubbleProps {
  /** First 1-2 lines of thinking text to preview */
  previewText: string;
}

/**
 * Shown during the  tiscing phase of Qwen inference.
 * Displays a grey, low-opacity preview of the first line of thinking
 * plus animated "Thinking…" dots.
 */
export function ThinkingBubble({ previewText }: ThinkingBubbleProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  // Animated dots — sequential opacity pulse
  const dot1 = useSharedValue(0.3);
  const dot2 = useSharedValue(0.3);
  const dot3 = useSharedValue(0.3);

  useEffect(() => {
    const createPulse = (sv: SharedValue<number>, delay: number) => {
      sv.value = withRepeat(
        withSequence(
          withTiming(0.3, { duration: 1 }),
          withTiming(1, { duration: 400, easing: Easing.inOut(Easing.ease) }, () => {}),
          withTiming(0.3, { duration: 400, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.3, { duration: 400 * 2 }),
        ),
        -1,
        false,
      );
    };

    // Stagger the pulses
    const t1 = setTimeout(() => createPulse(dot1, 0), 0);
    const t2 = setTimeout(() => createPulse(dot2, 200), 200);
    const t3 = setTimeout(() => createPulse(dot3, 400), 400);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      [dot1, dot2, dot3].forEach((d) => { d.value = 0.3; });
    };
  }, []);

  const d1Style = useAnimatedStyle(() => ({ opacity: dot1.value }));
  const d2Style = useAnimatedStyle(() => ({ opacity: dot2.value }));
  const d3Style = useAnimatedStyle(() => ({ opacity: dot3.value }));

  // Extract first meaningful line (skip empty/whitespace)
  const firstLine = previewText
    .split('\n')
    .map(l => l.trim())
    .find(l => l.length > 0) ?? '';

  return (
    <View style={{ gap: 8 }}>
      {/* Thinking preview line */}
      {firstLine.length > 0 && (
        <View
          style={{
            backgroundColor: isDark ? 'rgba(168,162,142,0.06)' : 'rgba(139,125,91,0.04)',
            borderRadius: 8,
            paddingHorizontal: 12,
            paddingVertical: 10,
            borderWidth: 1,
            borderColor: isDark ? 'rgba(212,160,23,0.06)' : 'rgba(139,125,91,0.06)',
          }}
        >
          <Text
            numberOfLines={2}
            style={{
              fontSize: 13,
              lineHeight: 18,
              color: isDark ? '#8A8270' : '#6B6040',
              opacity: 0.45,
            }}
          >
            {firstLine}
          </Text>
        </View>
      )}

      {/* Animated thinking indicator */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 3 }}>
          <Animated.View style={[d1Style, styles.dot]} />
          <Animated.View style={[d2Style, styles.dot]} />
          <Animated.View style={[d3Style, styles.dot]} />
        </View>
        <Text
          style={{
            fontSize: 12,
            color: isDark ? '#A8A28E' : '#8B7D5B',
            fontStyle: 'italic',
            opacity: 0.55,
          }}
        >
          Thinking…
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D4A017',
  },
});
