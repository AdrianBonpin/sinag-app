import { useEffect } from "react"
import { type ViewProps } from "react-native"
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated"

interface StreamingGlowProps extends ViewProps {
    /** Whether the glow animation is active */
    isStreaming: boolean
    children: React.ReactNode
}

/**
 * Wraps a view with an animated golden border glow.
 * Pulses subtly while isStreaming is true; fades out when false.
 */
export function StreamingGlow({
    isStreaming,
    children,
    style,
    ...props
}: StreamingGlowProps) {
    const glowOpacity = useSharedValue(0)
    const currentOpacity = useSharedValue(0.04)

    useEffect(() => {
        if (isStreaming) {
            // Pulsing glow
            glowOpacity.value = withRepeat(
                withTiming(0.12, {
                    duration: 1000,
                    easing: Easing.inOut(Easing.ease),
                }),
                -1,
                true, // reverse
            )
        } else {
            cancelAnimation(glowOpacity)
            // Fade out
            glowOpacity.value = withTiming(0, { duration: 400 })
        }
    }, [isStreaming])

    const borderStyle = useAnimatedStyle(() => ({
        borderColor: `rgba(212, 160, 23, ${glowOpacity.value})`,
    }))

    return (
        <Animated.View
            {...props}
            style={[style, borderStyle, { borderWidth: 1, borderRadius: 8 }]}
        >
            {children}
        </Animated.View>
    )
}
