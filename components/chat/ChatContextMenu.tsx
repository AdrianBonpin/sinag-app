import { useColorScheme } from "@/hooks/use-color-scheme"
import * as Haptics from "expo-haptics"
import { useEffect } from "react"
import {
    Modal,
    Pressable,
    Text,
    TouchableWithoutFeedback,
    View,
} from "react-native"
import Animated, {
    useAnimatedStyle,
    useSharedValue,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

export interface ContextMenuAction {
    key: string
    label: string
    icon: string
    onPress: () => void
}

interface ChatContextMenuProps {
    visible: boolean
    actions: ContextMenuAction[]
    onClose: () => void
}

/**
 * Custom animated bottom sheet context menu.
 * Replaces the system ActionSheet with a spring-animated modal.
 */
export function ChatContextMenu({
    visible,
    actions,
    onClose,
}: ChatContextMenuProps) {
    const colorScheme = useColorScheme() ?? "light"
    const isDark = colorScheme === "dark"
    const insets = useSafeAreaInsets()

    const translateY = useSharedValue(300)
    const backdropOpacity = useSharedValue(0)

    useEffect(() => {
        if (visible) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
            translateY.value = 0
            backdropOpacity.value = 1
        } else {
            translateY.value = 300
            backdropOpacity.value = 0
        }
    }, [visible])

    const sheetStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }))

    const backdropStyle = useAnimatedStyle(() => ({
        opacity: backdropOpacity.value,
    }))

    const handleClose = () => {
        Haptics.selectionAsync()
        onClose()
    }

    return (
        <Modal
            visible={visible}
            transparent
            animationType='none'
            onRequestClose={onClose}
        >
            <TouchableWithoutFeedback onPress={onClose}>
                <Animated.View
                    style={[
                        {
                            flex: 1,
                            backgroundColor: "rgba(0,0,0,0.4)",
                            justifyContent: "flex-end",
                        },
                        backdropStyle,
                    ]}
                >
                    <TouchableWithoutFeedback>
                        <Animated.View
                            style={[
                                {
                                    backgroundColor: isDark
                                        ? "#1C1C18"
                                        : "#FFFFFF",
                                    borderTopLeftRadius: 20,
                                    borderTopRightRadius: 20,
                                    paddingBottom: insets.bottom + 16,
                                    paddingTop: 8,
                                    shadowColor: "#000",
                                    shadowOffset: { width: 0, height: -4 },
                                    shadowOpacity: 0.15,
                                    shadowRadius: 20,
                                    elevation: 10,
                                },
                                sheetStyle,
                            ]}
                        >
                            {/* Handle bar */}
                            <View
                                style={{
                                    alignItems: "center",
                                    paddingVertical: 8,
                                }}
                            >
                                <View
                                    style={{
                                        width: 36,
                                        height: 4,
                                        borderRadius: 2,
                                        backgroundColor: isDark
                                            ? "#444"
                                            : "#D0D0D0",
                                    }}
                                />
                            </View>

                            {/* Action items */}
                            {actions.map((action, index) => (
                                <Pressable
                                    key={action.key}
                                    onPress={() => {
                                        Haptics.selectionAsync()
                                        action.onPress()
                                    }}
                                    style={({ pressed }) => ({
                                        flexDirection: "row",
                                        alignItems: "center",
                                        gap: 12,
                                        paddingHorizontal: 20,
                                        paddingVertical: 14,
                                        backgroundColor: pressed
                                            ? isDark
                                                ? "rgba(255,255,255,0.05)"
                                                : "rgba(0,0,0,0.04)"
                                            : "transparent",
                                    })}
                                >
                                    <Text style={{ fontSize: 18 }}>
                                        {action.icon}
                                    </Text>
                                    <Text
                                        style={{
                                            fontSize: 16,
                                            color: isDark
                                                ? "#F6F4E9"
                                                : "#2C2416",
                                            fontWeight: "500",
                                        }}
                                    >
                                        {action.label}
                                    </Text>
                                </Pressable>
                            ))}

                            {/* Cancel button */}
                            <Pressable
                                onPress={handleClose}
                                style={({ pressed }) => ({
                                    marginHorizontal: 16,
                                    marginTop: 8,
                                    paddingVertical: 12,
                                    borderRadius: 12,
                                    backgroundColor: pressed
                                        ? isDark
                                            ? "rgba(255,255,255,0.08)"
                                            : "rgba(0,0,0,0.06)"
                                        : isDark
                                          ? "rgba(255,255,255,0.05)"
                                          : "rgba(0,0,0,0.04)",
                                    alignItems: "center",
                                })}
                            >
                                <Text
                                    style={{
                                        fontSize: 16,
                                        color: isDark ? "#A8A28E" : "#8B7D5B",
                                        fontWeight: "600",
                                    }}
                                >
                                    Cancel
                                </Text>
                            </Pressable>
                        </Animated.View>
                    </TouchableWithoutFeedback>
                </Animated.View>
            </TouchableWithoutFeedback>
        </Modal>
    )
}
