import { useColorScheme } from "@/hooks/use-color-scheme"
import { Text, View } from "react-native"

interface MarkdownRendererProps {
    content: string
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
    const colorScheme = useColorScheme() ?? "light"
    const isDark = colorScheme === "dark"
    const codeBg = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)"

    const lines = content.split("\n")
    const elements: React.ReactNode[] = []

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]

        if (line.trim() === "") {
            elements.push(
                <View
                    key={`br-${i}`}
                    className='h-2'
                />,
            )
            continue
        }

        // Blockquote
        if (line.startsWith("> ") || line.trim() === ">") {
            const quoteContent = line.startsWith("> ")
                ? line.slice(2)
                : ""
            elements.push(
                <View
                    key={`bq-${i}`}
                    className='my-2 pl-3 py-1'
                    style={{
                        borderLeftWidth: 2,
                        borderLeftColor: isDark
                            ? "rgba(255,255,255,0.15)"
                            : "#C8C0B0",
                    }}
                >
                    <Text className='text-[14px] text-text-secondary font-sans italic leading-normal'>
                        {quoteContent ? renderInline(quoteContent, codeBg) : <Text>{' '}</Text>}
                    </Text>
                </View>,
            )
            continue
        }

        // Bullet list
        if (line.startsWith("- ") || line.startsWith("* ")) {
            elements.push(
                <View
                    key={`li-${i}`}
                    className='flex-row items-start my-1 pl-1'
                >
                    <Text className='text-[14px] text-text-secondary font-sans mr-2 mt-0.5'>
                        {"\u2022"}
                    </Text>
                    <View className='flex-1'>
                        <Text className='text-[15px] text-text-primary font-sans leading-normal'>
                            {renderInline(line.slice(2), codeBg)}
                        </Text>
                    </View>
                </View>,
            )
            continue
        }

        // Numbered list
        const numMatch = line.match(/^(\d+)\.\s+(.*)$/)
        if (numMatch) {
            elements.push(
                <View
                    key={`li-${i}`}
                    className='flex-row items-start my-1 pl-1'
                >
                    <Text className='text-[14px] text-text-secondary font-sans mr-2 mt-0.5 min-w-4.5'>
                        {numMatch[1]}.
                    </Text>
                    <View className='flex-1'>
                        <Text className='text-[15px] text-text-primary font-sans leading-normal'>
                            {renderInline(numMatch[2], codeBg)}
                        </Text>
                    </View>
                </View>,
            )
            continue
        }

        // Heading
        const headingMatch = line.match(/^(#{1,6})\s+(.*)$/)
        if (headingMatch) {
            const level = headingMatch[1].length
            const text = headingMatch[2]
            const fontSize = level === 1 ? 20 : level === 2 ? 17 : 15
            const marginTop = level === 1 ? 12 : 8
            elements.push(
                <Text
                    key={`h-${i}`}
                    className='font-bold text-text-primary font-serif'
                    style={{
                        fontSize,
                        lineHeight: fontSize * 1.3,
                        marginTop,
                        marginBottom: 4,
                    }}
                >
                    {text}
                </Text>,
            )
            continue
        }

        // Horizontal rule
        if (/^-{3,}$/.test(line.trim())) {
            elements.push(
                <View
                    key={`hr-${i}`}
                    className='my-3'
                    style={{
                        height: 1,
                        backgroundColor: isDark
                            ? "rgba(255,255,255,0.08)"
                            : "#E8E6D8",
                    }}
                />,
            )
            continue
        }

        // Regular paragraph
        elements.push(
            <Text
                key={`p-${i}`}
                className='text-text-primary font-sans'
                style={{
                    fontSize: 15,
                    lineHeight: 23,
                    marginTop: 2,
                    marginBottom: 2,
                }}
            >
                {renderInline(line, codeBg)}
            </Text>,
        )
    }

    return <View>{elements}</View>
}

function renderInline(text: string, codeBg: string): React.ReactNode[] {
    // Strip HTML tags — the model sometimes outputs raw anchor/span tags
    // that React Native Text can't render and looks broken.
    const cleaned = text.replace(/<[^>]*>/g, '')
    
    const result: React.ReactNode[] = []
    let pos = 0

    while (pos < cleaned.length) {
        const candidate = findNextPattern(cleaned, pos)

        if (candidate) {
            if (candidate.start > pos) {
                result.push(cleaned.slice(pos, candidate.start))
            }

            if (candidate.type === "bold") {
                result.push(
                    <Text
                        key={`b-${pos}`}
                        className='font-bold text-text-primary'
                    >
                        {candidate.content}
                    </Text>,
                )
            } else if (candidate.type === "italic") {
                result.push(
                    <Text
                        key={`i-${pos}`}
                        className='italic text-text-primary'
                    >
                        {candidate.content}
                    </Text>,
                )
            } else if (candidate.type === "code") {
                result.push(
                    <Text
                        key={`c-${pos}`}
                        className='font-mono text-[13px] px-1 rounded'
                        style={{ backgroundColor: codeBg, color: "#9E6B6B" }}
                    >
                        {candidate.content}
                    </Text>,
                )
            }

            pos = candidate.end
        } else {
            result.push(cleaned.slice(pos))
            break
        }
    }

    if (result.length === 0) {
        result.push(cleaned)
    }

    return result
}

function findNextPattern(
    text: string,
    start: number,
): { start: number; end: number; type: string; content: string } | null {
    const candidates: {
        start: number
        end: number
        type: string
        content: string
    }[] = []

    const codeIdx = text.indexOf("`", start)
    if (codeIdx !== -1) {
        const endIdx = text.indexOf("`", codeIdx + 1)
        if (endIdx !== -1 && endIdx > codeIdx + 1) {
            candidates.push({
                start: codeIdx,
                end: endIdx + 1,
                type: "code",
                content: text.slice(codeIdx + 1, endIdx),
            })
        }
    }

    const boldIdx = text.indexOf("**", start)
    if (boldIdx !== -1) {
        const endIdx = text.indexOf("**", boldIdx + 2)
        if (endIdx !== -1 && endIdx > boldIdx + 2) {
            candidates.push({
                start: boldIdx,
                end: endIdx + 2,
                type: "bold",
                content: text.slice(boldIdx + 2, endIdx),
            })
        }
    }

    const italicIdx = text.indexOf("*", start)
    if (italicIdx !== -1) {
        const endIdx = text.indexOf("*", italicIdx + 1)
        if (
            endIdx !== -1 &&
            endIdx > italicIdx + 1 &&
            !(text[italicIdx + 1] === "*" && text[endIdx + 1] === "*")
        ) {
            candidates.push({
                start: italicIdx,
                end: endIdx + 1,
                type: "italic",
                content: text.slice(italicIdx + 1, endIdx),
            })
        }
    }

    const underIdx = text.indexOf("_", start)
    if (underIdx !== -1) {
        const endIdx = text.indexOf("_", underIdx + 1)
        if (endIdx !== -1 && endIdx > underIdx + 1) {
            candidates.push({
                start: underIdx,
                end: endIdx + 1,
                type: "italic",
                content: text.slice(underIdx + 1, endIdx),
            })
        }
    }

    if (candidates.length === 0) {
        return null
    }

    candidates.sort((a, b) => a.start - b.start)
    return candidates[0]
}
