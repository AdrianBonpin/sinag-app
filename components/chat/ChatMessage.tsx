import { useColorScheme } from "@/hooks/use-color-scheme"
import type { ChatMessage } from "@/src/stores/chatStore"
import { Ionicons } from "@expo/vector-icons"
import * as Clipboard from "expo-clipboard"
import * as Speech from "expo-speech"
import { useCallback, useEffect, useState } from "react"
import { Alert, Pressable, Text, View, useWindowDimensions } from "react-native"
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withTiming,
} from "react-native-reanimated"
import { ChatContextMenu, type ContextMenuAction } from "./ChatContextMenu"
import { MarkdownRenderer } from "./MarkdownRenderer"
import { StreamingGlow } from "./StreamingGlow"

// ── Thinking / Response Split ─────────────────────────────────
// Models output a thinking preamble followed by the actual
// response. This separator (an HTML-like tag) marks the boundary.
// Set to "" to disable splitting and show everything as one stream.
const THINKING_SEPARATOR = "<think></think>"

// ── Props ──────────────────────────────────────────────────────

interface ChatMessageProps {
    message: ChatMessage
    index?: number
    totalMessages?: number
    previousRole?: string | null
}

// ── Main Component ─────────────────────────────────────────────

export function ChatMessageItem({
    message,
    index,
    totalMessages,
    previousRole,
}: ChatMessageProps) {
    const { width } = useWindowDimensions()
    const colorScheme = useColorScheme() ?? "light"
    const isDark = colorScheme === "dark"
    const bubbleMaxWidth = width * 0.78

    if (message.role === "system") {
        return null
    }

    const isUser = message.role === "user"
    const timestamp = new Date(message.timestamp).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
    })

    const rawContent = message.displayContent ?? message.content
    const isStreaming = message.isStreamingResponse ?? message.content === ""

    // Split thinking from response using structured tags AND freeform patterns.
    // Qwen 0.8B may output either format despite force_pure_content:true.
    //
    // Phase 1: Try structured <think></think> separator
    let responseText = rawContent;
    const splitIdx = THINKING_SEPARATOR
        ? rawContent.indexOf(THINKING_SEPARATOR)
        : -1;
    if (splitIdx > 20 && splitIdx < rawContent.length - 10) {
        responseText = rawContent.slice(splitIdx + THINKING_SEPARATOR.length);
    }

    // Phase 2: If no structured separator, try freeform thinking patterns
    if (responseText === rawContent) {
        const freeformPatterns = [
            /^Thinking Process\s*:\s*$/im,
            /^\*\s{1,4}(Role|Language|Formatting|Bible Tools|Knowledge|Crisis Care)\s*:/im,
            /^Let me (think|analyze|check|review)\b/im,
            /^Okay[,;]?\s*(let me|I('ll|\s+will))\b/im,
        ];
        const lines = rawContent.split('\n');
        let thinkingCount = 0;
        let cutIdx = 0;
        for (let i = 0; i < lines.length; i++) {
            const t = lines[i].trim();
            if (t.length === 0 && thinkingCount > 0) continue;
            if (freeformPatterns.some((p) => p.test(t))) {
                thinkingCount++;
                cutIdx = i + 1;
            } else if (thinkingCount >= 2 && t.length > 0) {
                break;
            } else {
                break;
            }
        }
        if (thinkingCount >= 2 && cutIdx > 0) {
            responseText = lines.slice(cutIdx).join('\n').trim();
        }
    }

    const [menuVisible, setMenuVisible] = useState(false)

    // ── User message ──
    if (isUser) {
        if (message.action) {
            return (
                <UserActionCard
                    message={message}
                    timestamp={timestamp}
                    maxWidth={bubbleMaxWidth}
                    previousRole={previousRole}
                    onLongPress={() => setMenuVisible(true)}
                />
            )
        }

        const isConsecutiveUser = previousRole === "user"
        const marginTop = isConsecutiveUser ? 4 : 10

        return (
            <Pressable
                onLongPress={() => setMenuVisible(true)}
                delayLongPress={500}
            >
                <View>
                    <View
                        className='px-4 items-end'
                        style={{ marginTop }}
                    >
                        <View
                            style={{
                                maxWidth: bubbleMaxWidth,
                                backgroundColor: isDark
                                    ? "rgba(212,160,23,0.10)"
                                    : "#F5F3ED",
                                borderTopLeftRadius: 20,
                                borderTopRightRadius: 20,
                                borderBottomLeftRadius: 20,
                                borderBottomRightRadius: 6,
                                borderWidth: 1,
                                borderColor: isDark
                                    ? "rgba(255,255,255,0.04)"
                                    : "rgba(139,125,91,0.08)",
                                padding: 14,
                            }}
                        >
                            <Text className='text-text-primary font-sans text-[15px] leading-normal'>
                                {rawContent}
                            </Text>
                        </View>
                        <Text className='text-[11px] text-text-secondary mt-1.5 font-sans'>
                            {timestamp}
                        </Text>
                    </View>
                </View>
            </Pressable>
        )
    }

    // ── Assistant (Aliw) message ──
    const isConsecutiveAssistant = previousRole === "assistant"
    const showName = !isConsecutiveAssistant
    const marginTop = isConsecutiveAssistant ? 4 : 10

    const buildContextActions = useCallback((): ContextMenuAction[] => {
        const plainText = responseText
            .replace(/\*\*(.+?)\*\*/g, "$1")
            .replace(/\*(.+?)\*/g, "$1")
            .replace(/`(.+?)`/g, "$1")
            .trim()

        return [
            {
                key: "copy",
                label: "Copy Text",
                icon: "",
                onPress: () => {
                    const copyText = responseText
                        .replace(/\*\*(.+?)\*\*/g, "$1")
                        .replace(/\*(.+?)\*/g, "$1")
                        .replace(/`(.+?)`/g, "$1")
                        .trim()
                    Clipboard.setStringAsync(copyText || plainText)
                    setMenuVisible(false)
                },
            },
            {
                key: "read-aloud",
                label: "Read Aloud",
                icon: "",
                onPress: () => {
                    Speech.speak(plainText, { language: "en-US", rate: 0.85 })
                    setMenuVisible(false)
                },
            },
            {
                key: "report",
                label: "Report Issue",
                icon: "",
                onPress: () => {
                    setMenuVisible(false)
                    Alert.alert(
                        "Thank you",
                        "This message has been flagged for review.",
                    )
                },
            },
        ]
    }, [responseText])

    return (
        <>
            <Pressable
                onLongPress={() => setMenuVisible(true)}
                delayLongPress={500}
            >
                <View>
                    <View
                        className='px-4 items-start'
                        style={{ marginTop }}
                    >
                        {showName && (
                            <View className='mb-1.5'>
                                <Text className='text-[11px] text-text-secondary font-sans'>
                                    Aliw
                                </Text>
                            </View>
                        )}

                        <View style={{ maxWidth: width * 0.82 }}>
                            <StreamingGlow isStreaming={isStreaming}>
                                <View
                                    className='p-4 overflow-hidden'
                                    style={{
                                        backgroundColor: isDark
                                            ? "#171714"
                                            : "#FFFFFF",
                                        borderTopLeftRadius: 6,
                                        borderTopRightRadius: 20,
                                        borderBottomLeftRadius: 20,
                                        borderBottomRightRadius: 20,
                                        shadowColor: "#000",
                                        shadowOffset: { width: 0, height: 3 },
                                        shadowOpacity: isDark ? 0.25 : 0.08,
                                        shadowRadius: 14,
                                        elevation: isDark ? 4 : 2,
                                    }}
                                >
                                    {/* Stream content directly - no split */}
                                    {responseText.trim() !== "" ? (
                                        <MarkdownRenderer
                                            content={responseText}
                                        />
                                    ) : (
                                        <ThinkingIndicator isDark={isDark} />
                                    )}
                                </View>
                            </StreamingGlow>
                        </View>

                        <Text className='text-[11px] text-text-secondary mt-1.5 font-sans'>
                            {timestamp}
                        </Text>
                    </View>
                </View>
            </Pressable>

            <ChatContextMenu
                visible={menuVisible}
                actions={buildContextActions()}
                onClose={() => setMenuVisible(false)}
            />
        </>
    )
}

// ── Thinking Indicator ─────────────────────────────────────

function ThinkingIndicator({ isDark }: { isDark: boolean }) {
    const dot1 = useSharedValue(0.3)
    const dot2 = useSharedValue(0.3)
    const dot3 = useSharedValue(0.3)

    useEffect(() => {
        const createPulse = (
            sv: ReturnType<typeof useSharedValue<number>>,
            delay: number,
        ) => {
            sv.value = withRepeat(
                withSequence(
                    withTiming(0.3, { duration: 1 }),
                    withTiming(1, {
                        duration: 400,
                        easing: Easing.inOut(Easing.ease),
                    }),
                    withTiming(0.3, {
                        duration: 400,
                        easing: Easing.inOut(Easing.ease),
                    }),
                    withTiming(0.3, { duration: 400 * 2 }),
                ),
                -1,
                false,
            )
        }

        const t1 = setTimeout(() => createPulse(dot1, 0), 0)
        const t2 = setTimeout(() => createPulse(dot2, 200), 200)
        const t3 = setTimeout(() => createPulse(dot3, 400), 400)

        return () => {
            clearTimeout(t1)
            clearTimeout(t2)
            clearTimeout(t3)
        }
    }, [])

    const d1Style = useAnimatedStyle(() => ({ opacity: dot1.value }))
    const d2Style = useAnimatedStyle(() => ({ opacity: dot2.value }))
    const d3Style = useAnimatedStyle(() => ({ opacity: dot3.value }))

    return (
        <View className='flex-row items-center gap-2 py-1.5'>
            <View className='flex-row gap-1'>
                <Animated.View
                    style={[
                        d1Style,
                        {
                            width: 5,
                            height: 5,
                            borderRadius: 2.5,
                            backgroundColor: "#D4A017",
                        },
                    ]}
                />
                <Animated.View
                    style={[
                        d2Style,
                        {
                            width: 5,
                            height: 5,
                            borderRadius: 2.5,
                            backgroundColor: "#D4A017",
                        },
                    ]}
                />
                <Animated.View
                    style={[
                        d3Style,
                        {
                            width: 5,
                            height: 5,
                            borderRadius: 2.5,
                            backgroundColor: "#D4A017",
                        },
                    ]}
                />
            </View>
            <Text
                style={{
                    fontSize: 13,
                    fontStyle: "italic",
                    color: isDark ? "#A8A28E" : "#8B7D5B",
                    opacity: 0.55,
                }}
            >
                Thinking...
            </Text>
        </View>
    )
}

// ── UserActionCard ─────────────────────────────────────────────

function UserActionCard({
    message,
    timestamp,
    maxWidth,
    previousRole,
    onLongPress,
}: {
    message: ChatMessage
    timestamp: string
    maxWidth: number
    previousRole?: string | null
    onLongPress: () => void
}) {
    const colorScheme = useColorScheme() ?? "light"
    const isDark = colorScheme === "dark"
    const action = message.action!

    const reference =
        action.verse !== undefined
            ? `${action.bookName} ${action.chapter}:${action.verse}`
            : `${action.bookName} ${action.chapter}`

    const isExplain = action.type === "explain"
    const isConsecutiveUser = previousRole === "user"
    const marginTop = isConsecutiveUser ? 4 : 10

    return (
        <Pressable
            onLongPress={onLongPress}
            delayLongPress={500}
        >
            <View>
                <View
                    className='px-4 items-end'
                    style={{ marginTop }}
                >
                    <View
                        style={{
                            maxWidth: maxWidth,
                            backgroundColor: isDark
                                ? "rgba(212,160,23,0.08)"
                                : "#F8F6F0",
                            borderBottomRightRadius: 6,
                            borderTopLeftRadius: 18,
                            borderTopRightRadius: 18,
                            borderBottomLeftRadius: 18,
                            borderWidth: 1,
                            borderColor: isDark
                                ? "rgba(255,255,255,0.06)"
                                : "#E8E6D8",
                            padding: 14,
                        }}
                    >
                        <View className='flex-row items-center gap-2 mb-2.5'>
                            <View
                                className='w-6 h-6 rounded-full items-center justify-center'
                                style={{
                                    backgroundColor: isExplain
                                        ? isDark
                                            ? "rgba(212,160,23,0.20)"
                                            : "#F0E8D0"
                                        : isDark
                                          ? "rgba(90,127,212,0.20)"
                                          : "#E5E8F0",
                                }}
                            >
                                <Ionicons
                                    name={
                                        isExplain
                                            ? "bulb-outline"
                                            : "chatbubble-outline"
                                    }
                                    size={13}
                                    color={
                                        isExplain
                                            ? isDark
                                                ? "#D4A017"
                                                : "#8B7D5B"
                                            : isDark
                                              ? "#5B8DEF"
                                              : "#5A7FD4"
                                    }
                                />
                            </View>
                            <Text
                                className='text-[12px] font-sans font-semibold uppercase tracking-wide'
                                style={{
                                    color: isExplain
                                        ? isDark
                                            ? "#D4A017"
                                            : "#8B7D5B"
                                        : isDark
                                          ? "#5B8DEF"
                                          : "#5A7FD4",
                                }}
                            >
                                {isExplain ? "Explain" : "Open in Chat"}
                            </Text>
                        </View>

                        <Text className='text-[15px] text-text-primary font-serif font-semibold leading-[1.4]'>
                            {reference}
                        </Text>

                        {action.verseText && (
                            <View
                                className='mt-2.5 pl-3 py-1'
                                style={{
                                    borderLeftWidth: 2,
                                    borderLeftColor: isDark
                                        ? "rgba(255,255,255,0.12)"
                                        : "#D0C8B8",
                                }}
                            >
                                <Text className='text-[13px] text-text-secondary font-sans italic leading-normal'>
                                    "{action.verseText}"
                                </Text>
                            </View>
                        )}
                    </View>
                    <Text className='text-[11px] text-text-secondary mt-1.5 font-sans'>
                        {timestamp}
                    </Text>
                </View>
            </View>
        </Pressable>
    )
}
