import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';
import { useColorScheme } from '@/hooks/use-color-scheme';
import * as Haptics from 'expo-haptics';

export type BreathingPhase = 'inhale' | 'hold' | 'exhale' | 'rest';

export interface BreathingPattern {
  inhale: number; // seconds
  hold: number;
  exhale: number;
  rest: number;   // pause between cycles
}

export const BREATHING_PATTERNS: Record<string, BreathingPattern> = {
  '4-7-8': { inhale: 4, hold: 7, exhale: 8, rest: 1 },
  'box':   { inhale: 4, hold: 4, exhale: 4, rest: 1 },
};

interface BreathingCircleProps {
  pattern: BreathingPattern;
  isActive: boolean;
  onPhaseChange?: (phase: BreathingPhase) => void;
  onCycleComplete?: () => void;
}

export default function BreathingCircle({
  pattern,
  isActive,
  onPhaseChange,
  onCycleComplete,
}: BreathingCircleProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0.7);

  const circleColor = isDark ? '#D4A017' : '#FFDE63';

  const cycleDurationMs = useMemo(() => {
    return (pattern.inhale + pattern.hold + pattern.exhale + pattern.rest) * 1000;
  }, [pattern]);

  useEffect(() => {
    if (!isActive) {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      scale.value = 0.6;
      opacity.value = 0.7;
      return;
    }

    const inhaleMs = pattern.inhale * 1000;
    const holdMs = pattern.hold * 1000;
    const exhaleMs = pattern.exhale * 1000;
    const restMs = pattern.rest * 1000;

    scale.value = withRepeat(
      withSequence(
        withTiming(1.0, { duration: inhaleMs, easing: Easing.inOut(Easing.ease) }),
        withTiming(1.0, { duration: holdMs }),
        withTiming(0.6, { duration: exhaleMs, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.6, { duration: restMs }),
      ),
      -1, // infinite
      false
    );

    opacity.value = withRepeat(
      withSequence(
        withTiming(1.0, { duration: inhaleMs }),
        withTiming(1.0, { duration: holdMs }),
        withTiming(0.7, { duration: exhaleMs }),
        withTiming(0.7, { duration: restMs }),
      ),
      -1,
      false
    );

    // Phase tracking via interval
    let elapsed = 0;
    const intervalId = setInterval(() => {
      elapsed += 500;
      const cycleMs = inhaleMs + holdMs + exhaleMs + restMs;
      const timeInCycle = elapsed % cycleMs;

      if (timeInCycle < inhaleMs) {
        onPhaseChange?.('inhale');
      } else if (timeInCycle < inhaleMs + holdMs) {
        onPhaseChange?.('hold');
      } else if (timeInCycle < inhaleMs + holdMs + exhaleMs) {
        onPhaseChange?.('exhale');
      } else {
        onPhaseChange?.('rest');
      }

      // Haptic on phase transitions
      const prevTime = (elapsed - 500) % cycleMs;
      if (
        (prevTime < inhaleMs && timeInCycle >= inhaleMs) ||
        (prevTime < inhaleMs + holdMs && timeInCycle >= inhaleMs + holdMs) ||
        (prevTime < inhaleMs + holdMs + exhaleMs && timeInCycle >= inhaleMs + holdMs + exhaleMs)
      ) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }

      // Cycle complete check
      if (timeInCycle < 500 && elapsed > cycleMs) {
        onCycleComplete?.();
      }
    }, 500);

    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      clearInterval(intervalId);
    };
  }, [isActive, pattern, onPhaseChange, onCycleComplete]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <View className="items-center justify-center" style={{ minHeight: 260 }}>
      <Animated.View
        style={[
          {
            width: 200,
            height: 200,
            borderRadius: 100,
            backgroundColor: circleColor,
          },
          animatedStyle,
        ]}
      />
    </View>
  );
}
