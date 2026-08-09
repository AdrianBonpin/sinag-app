import { useEffect } from 'react';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';

export function HelloWave() {
  const rotation = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(25, { duration: 150, easing: Easing.linear }),
      8, // 4 full cycles (forward + back = 1 cycle)
      true, // reverse
    );

    return () => cancelAnimation(rotation);
  }, []);

  return (
    <Animated.Text
      style={{
        fontSize: 28,
        lineHeight: 32,
        marginTop: -6,
        ...animatedStyle,
      }}>
      👋
    </Animated.Text>
  );
}
