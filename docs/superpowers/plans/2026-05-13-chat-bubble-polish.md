# Chat Bubble Polish Implementation Plan

> **CURRENT PROGRESS:** ✅ ALL 12 TASKS COMPLETE

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polish AI chat with thinking display (1-line preview → collapsible chip), Reanimated bubble animations, custom context menu, and context-aware suggested questions.

**Architecture:** Extend `llamaRnService` with dual callbacks for thinking vs response tokens. Add `thinking` field to `ChatMessage`. Create 5 new chat sub-components with Reanimated animations. Replace system ActionSheet with custom animated bottom sheet. Rewrite `SuggestedQuestions` to use template interpolation + evergreen pool.

**Tech Stack:** React Native, expo-router, Zustand (chatStore), react-native-reanimated, expo-haptics, expo-speech, expo-clipboard, llama.rn

---

## File Map

| File | Change | Responsibility |
|---|---|---|
| `src/services/ai/llamaRnService.ts` | Modify | Fix thinking tag constants; add `onThinkingChunk`/`onResponseChunk` callbacks |
| `src/services/ai/onDeviceService.ts` | Modify | Pass through dual callbacks for llama-rn backend |
| `src/stores/chatStore.ts` | Modify | Add `thinking`, `isStreamingThinking`, `isStreamingResponse`; add `updateMessageThinking()` |
| `app/chat.tsx` | Modify | Wire dual callbacks; pass context to SuggestedQuestions; update orphan recovery |
| `components/chat/ThinkingBubble.tsx` | Create | Thinking preview line + animated "Thinking…" dots |
| `components/chat/ThinkingCollapsed.tsx` | Create | "💭 Show thinking" collapsible chip |
| `components/chat/ThinkingExpanded.tsx` | Create | Full thinking text with "Hide thinking" toggle |
| `components/chat/StreamingGlow.tsx` | Create | Animated border glow wrapper for streaming bubbles |
| `components/chat/ChatContextMenu.tsx` | Create | Custom animated bottom sheet replacing ActionSheet |
| `components/chat/ChatMessage.tsx` | Modify | Integrate new components + Reanimated entry animation |
| `components/chat/SuggestedQuestions.tsx` | Modify | Context-aware templates + evergreen pool |
| `components/chat/TypingIndicator.tsx` | Delete | Replaced by ThinkingBubble |
| `components/chat/WelcomeCard.tsx` | Modify | Minor spacing/context adjustment |

---

### Task 1: Fix thinking tag detection & add dual callbacks in llamaRnService

**Files:**
- Modify: `src/services/ai/llamaRnService.ts`

- [x] **Step 1: Fix THINK_START/THINK_END constants and add dual callback signature**

Replace the broken tag constants and update the function signature. The current `streamLlamaRnInference` accepts a single `onChunk` callback. The new version accepts two separate callbacks.

```typescript
// Replace lines 121-124:
const THINK_START = '<think>';
const THINK_END = '</think>';
const THINK_START_LEN = THINK_START.length;
const THINK_END_LEN = THINK_END.length;
```

Update function signature (around line 120):

```typescript
export async function streamLlamaRnInference(
  messages: AIMessage[],
  systemPrompt: string,
  onThinkingChunk: (accumulatedThinking: string) => void,
  onResponseChunk: (accumulatedResponse: string) => void,
): Promise<string> {
```

- [x] **Step 2: Replace onChunk calls with thinking-aware dual callbacks**

Replace the token handling logic (lines 183-215) to emit to the correct callback. The thinking callback receives accumulated thinking text; the response callback receives accumulated response text. Remove `fullText` accumulation in favor of separate tracking.

Replace the entire token callback body (inside `activeContext.completion(..., (data: any) => { ... })`):

```typescript
    (data: any) => {
      const token = data?.token || '';
      if (!token) return;

      buffer += token;
      if (buffer.length > bufferMax) {
        buffer = buffer.slice(buffer.length - bufferMax);
      }

      if (!inThinking) {
        // Check for <think> start tag
        if (buffer.includes(THINK_START)) {
          inThinking = true;
          // Extract text before the tag
          const idx = buffer.lastIndexOf(THINK_START);
          const preThink = buffer.slice(0, idx);
          if (preThink) {
            fullText += preThink;
            onResponseChunk(fullText);
          }
          buffer = '';
          return;
        }

        // Not in thinking — emit as response
        fullText += token;
        if (fullText.length > THINK_START_LEN) {
          onResponseChunk(fullText);
        }
      } else {
        // In thinking — accumulate thinking text
        thinkingText += token;

        // Emit accumulated thinking for the preview line
        onThinkingChunk(thinkingText);

        // Check for </think> end tag
        if (buffer.includes(THINK_END)) {
          // Find text after the closing tag
          const idx = buffer.lastIndexOf(THINK_END) + THINK_END_LEN;
          const afterThink = buffer.slice(idx);
          inThinking = false;
          buffer = '';
          // Emit final thinking state
          onThinkingChunk(thinkingText);
          if (afterThink) {
            fullText += afterThink;
            onResponseChunk(fullText);
          }
          return;
        }
      }
    },
```

- [x] **Step 3: Handle fallback when thinking never closes**

Replace the post-completion fallback (lines 218-221):

```typescript
  // If we ended while still in thinking mode, treat remaining as response
  if (inThinking && buffer) {
    const cleanedBuffer = buffer.replace(/<\/?think>/g, '');
    fullText += cleanedBuffer;
    onResponseChunk(fullText);
    // Emit final thinking text
    onThinkingChunk(thinkingText);
  }
```

- [x] **Step 4: Update tool-call continuation to use onResponseChunk**

In the tool execution continuation (around line 250), replace `onChunk(fullText)` with `onResponseChunk(fullText)`:

```typescript
        (data: any) => {
          const token = data?.token || '';
          if (token) {
            fullText += token;
            onResponseChunk(fullText);
          }
        },
```

- [x] **Step 5: Verify the file compiles**

```bash
npx tsc --noEmit src/services/ai/llamaRnService.ts 2>&1 | head -20
```

Expected: No type errors related to the signature change (may show pre-existing errors for other files — that's fine).

---

### Task 2: Extend ChatMessage type and add updateMessageThinking in chatStore

**Files:**
- Modify: `src/stores/chatStore.ts`

- [x] **Step 1: Add fields to ChatMessage interface**

At line ~22, add the new fields to the `ChatMessage` interface:

```typescript
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  status?: 'sending' | 'sent' | 'error';
  displayContent?: string;
  action?: {
    type: 'explain' | 'verse_context';
    bookName: string;
    chapter: number;
    verse?: number;
    verseText?: string;
  };
  /** Complete thinking text from model's reasoning phase */
  thinking?: string;
  /** True while the model is inside <think>…</think> tags */
  isStreamingThinking?: boolean;
  /** True while the model is emitting response tokens after </think> */
  isStreamingResponse?: boolean;
}
```

Remove the old `thinking?: string;` field (line ~42) that says "debug-only, never persisted, never sent to AI".

- [x] **Step 2: Add updateMessageThinking action to ChatActions interface**

At line ~48, add the new action:

```typescript
export interface ChatActions {
  addMessage: (message: ChatMessage) => void;
  updateMessageContent: (id: string, content: string) => void;
  updateMessageThinking: (id: string, thinking: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  resetConversation: () => void;
  loadConversation: () => void;
}
```

- [x] **Step 3: Implement updateMessageThinking in store**

In the `create<ChatStore>` call, add the implementation after `updateMessageContent`:

```typescript
  updateMessageThinking: (id: string, thinking: string) => {
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === id ? { ...m, thinking, isStreamingThinking: true } : m
      ),
    }));
  },
```

- [x] **Step 4: Ensure thinking is excluded from AI context**

Verify that `getMessagesForAI()` only maps `role` and `content` (it already does — no change needed). Add a comment confirming this:

```typescript
// NOTE: `thinking` and `isStreaming*` fields are intentionally excluded here.
// Only `role` and `content` are sent to the AI.
export function getMessagesForAI(messages: ChatMessage[]): AIMessage[] {
```

- [x] **Step 5: Verify the file compiles**

```bash
npx tsc --noEmit src/stores/chatStore.ts 2>&1 | head -20
```

Expected: No type errors.

---

### Task 3: Update onDeviceService and chat.tsx wiring for dual callbacks

**Files:**
- Modify: `src/services/ai/onDeviceService.ts`
- Modify: `app/chat.tsx`

- [x] **Step 1: Update streamOnDeviceInference in onDeviceService.ts**

At line ~149, update the function signature and llama-rn call to accept dual callbacks:

```typescript
export async function streamOnDeviceInference(
  messages: AIMessage[],
  systemPrompt: string,
  onThinkingChunk: (accumulatedThinking: string) => void,
  onResponseChunk: (accumulatedResponse: string) => void,
): Promise<string> {
  const backend = await getActiveBackend();

  switch (backend.type) {
    case 'apple-fm':
    case 'expo-ai-kit-gemma': {
      try {
        const result = await expoStream(messages, onResponseChunk, systemPrompt);
        expoStartUnload();
        return result;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (
          backend.type === 'apple-fm' &&
          (message.includes('not supported') || message.includes('not available') || message.includes('Apple Intelligence'))
        ) {
          markAppleFMUnavailable();
        }
        throw error;
      }
    }

    case 'llama-rn': {
      const result = await streamLlamaRnInference(messages, systemPrompt, onThinkingChunk, onResponseChunk);
      startLlamaRnUnloadTimer();
      return result;
    }

    case 'none':
      throw new Error(
        'On-device AI is not supported on this device. Switch to Cloud AI in Settings.',
      );

    default:
      throw new Error('Unknown on-device backend.');
  }
}
```

- [x] **Step 2: Update inferOnDevice to use dual callbacks**

At line ~188, update `inferOnDevice` — for the llama-rn non-streaming fallback, pass no-op callbacks:

```typescript
    case 'llama-rn': {
      let fullText = '';
      let thinkingText = '';
      const result = await streamLlamaRnInference(messages, systemPrompt,
        (thinking) => { thinkingText = thinking; },
        (text) => { fullText = text; }
      );
      startLlamaRnUnloadTimer();
      return result;
    }
```

- [x] **Step 3: Update sendOnDeviceRequest in chat.tsx**

In `app/chat.tsx`, update the `sendOnDeviceRequest` function (around line 72) to accept dual callbacks:

```typescript
async function sendOnDeviceRequest(
  messages: AIMessage[],
  onThinkingChunk: (text: string) => void,
  onResponseChunk: (text: string) => void,
): Promise<string> {
  try {
    const available = await isOnDeviceAvailable();
    if (!available) {
      const backend = await getActiveBackend();
      if (backend.type === 'none') {
        throw new Error(
          'On-device AI is not supported on this device. Switch to Cloud AI in Settings.',
        );
      }
      throw new Error(
        'On-device AI is not available right now. Try again or switch to Cloud AI in Settings.',
      );
    }

    const systemMessage = messages.find((m) => m.role === 'system');
    const nonSystemMessages = messages.filter((m) => m.role !== 'system');
    const systemPrompt = systemMessage?.content ?? '';

    await loadOnDeviceModel();

    const result = await streamOnDeviceInference(
      nonSystemMessages,
      systemPrompt,
      onThinkingChunk,
      onResponseChunk,
    );

    return result;
  } catch (err: any) {
    // ... existing error handling unchanged ...
```

- [x] **Step 4: Update sendAIRequest callback wiring**

In `sendAIRequest` (around line 194), update the on-device path to pass dual callbacks:

```typescript
      if (aiMode === 'on-device') {
        usedOnDevice = true;
        finalText = await sendOnDeviceRequest(
          [
            { role: 'system' as const, content: localSystemPrompt },
            ...allMessages,
          ],
          (thinkingText: string) => {
            updateMessageThinking(assistantId, thinkingText);
          },
          (text: string) => {
            currentContent = text;
            updateMessageContent(assistantId, text);
            // When response starts streaming, mark thinking as complete
            const state = useChatStore.getState();
            const msg = state.messages.find(m => m.id === assistantId);
            if (msg?.isStreamingThinking) {
              useChatStore.setState({
                messages: state.messages.map(m =>
                  m.id === assistantId
                    ? { ...m, isStreamingThinking: false, isStreamingResponse: true }
                    : m
                ),
              });
            }
          }
        );
      }
```

- [x] **Step 5: Verify TypeScript compilation**

```bash
npx tsc --noEmit 2>&1 | head -30
```

Expected: No new type errors introduced.

---

### Task 4: Create ThinkingBubble component

**Files:**
- Create: `components/chat/ThinkingBubble.tsx`

- [x] **Step 1: Create ThinkingBubble.tsx**

```typescript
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
import { useColorScheme } from '@/hooks/use-color-scheme';

interface ThinkingBubbleProps {
  /** First 1-2 lines of thinking text to preview */
  previewText: string;
}

/**
 * Shown during the <think> phase of Qwen inference.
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
    const createPulse = (sv: Animated.SharedValue<number>, delay: number) => {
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
              color: isDark ? '#A8A28E' : '#8B7D5B',
              opacity: 0.55,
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
```

- [x] **Step 2: Verify the file compiles**

```bash
npx tsc --noEmit components/chat/ThinkingBubble.tsx 2>&1 | head -10
```

Expected: No errors.

---

### Task 5: Create ThinkingCollapsed and ThinkingExpanded components

**Files:**
- Create: `components/chat/ThinkingCollapsed.tsx`
- Create: `components/chat/ThinkingExpanded.tsx`

- [x] **Step 1: Create ThinkingCollapsed.tsx**

```typescript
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
          backgroundColor: isDark ? 'rgba(168,162,142,0.08)' : 'rgba(139,125,91,0.06)',
          borderRadius: 12,
          alignSelf: 'flex-start',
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
```

- [x] **Step 2: Create ThinkingExpanded.tsx**

```typescript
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
          backgroundColor: isDark ? 'rgba(168,162,142,0.05)' : 'rgba(139,125,91,0.04)',
          borderRadius: 10,
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderWidth: 1,
          borderColor: isDark ? 'rgba(168,162,142,0.10)' : 'rgba(139,125,91,0.08)',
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
            opacity: 0.75,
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
```

- [x] **Step 3: Verify files compile**

```bash
npx tsc --noEmit components/chat/ThinkingCollapsed.tsx components/chat/ThinkingExpanded.tsx 2>&1 | head -10
```

Expected: No errors.

---

### Task 6: Create StreamingGlow component

**Files:**
- Create: `components/chat/StreamingGlow.tsx`

- [x] **Step 1: Create StreamingGlow.tsx**

```typescript
import { useEffect } from 'react';
import { View, type ViewProps } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';

interface StreamingGlowProps extends ViewProps {
  /** Whether the glow animation is active */
  isStreaming: boolean;
  children: React.ReactNode;
}

/**
 * Wraps a view with an animated golden border glow.
 * Pulses subtly while isStreaming is true; fades out when false.
 */
export function StreamingGlow({ isStreaming, children, style, ...props }: StreamingGlowProps) {
  const glowOpacity = useSharedValue(0.04);
  const currentOpacity = useSharedValue(0.04);

  useEffect(() => {
    if (isStreaming) {
      // Pulsing glow
      glowOpacity.value = withRepeat(
        withTiming(0.12, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        -1,
        true, // reverse
      );
    } else {
      cancelAnimation(glowOpacity);
      // Fade out
      glowOpacity.value = withTiming(0, { duration: 400 });
    }
  }, [isStreaming]);

  const borderStyle = useAnimatedStyle(() => ({
    borderColor: `rgba(212, 160, 23, ${glowOpacity.value})`,
  }));

  return (
    <Animated.View
      {...props}
      style={[
        style,
        borderStyle,
        { borderWidth: 1 },
      ]}
    >
      {children}
    </Animated.View>
  );
}
```

- [x] **Step 2: Verify the file compiles**

```bash
npx tsc --noEmit components/chat/StreamingGlow.tsx 2>&1 | head -10
```

Expected: No errors.

---

### Task 7: Create ChatContextMenu component

**Files:**
- Create: `components/chat/ChatContextMenu.tsx`

- [x] **Step 1: Create ChatContextMenu.tsx**

```typescript
import { useEffect } from 'react';
import {
  Modal,
  Pressable,
  Text,
  View,
  TouchableWithoutFeedback,
  Platform,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@/hooks/use-color-scheme';

export interface ContextMenuAction {
  key: string;
  label: string;
  icon: string;
  onPress: () => void;
}

interface ChatContextMenuProps {
  visible: boolean;
  actions: ContextMenuAction[];
  onClose: () => void;
}

/**
 * Custom animated bottom sheet context menu.
 * Replaces the system ActionSheet with a spring-animated modal.
 */
export function ChatContextMenu({ visible, actions, onClose }: ChatContextMenuProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();

  const translateY = useSharedValue(300);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      translateY.value = withSpring(0, { damping: 25, stiffness: 170 });
      backdropOpacity.value = withTiming(0.4, { duration: 200 });
    } else {
      translateY.value = withSpring(300, { damping: 25, stiffness: 170 });
      backdropOpacity.value = withTiming(0, { duration: 200 });
    }
  }, [visible]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const handleClose = () => {
    Haptics.selectionAsync();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View
          style={[
            {
              flex: 1,
              backgroundColor: '#000',
              justifyContent: 'flex-end',
            },
            backdropStyle,
          ]}
        >
          <TouchableWithoutFeedback>
            <Animated.View
              style={[
                {
                  backgroundColor: isDark ? '#1C1C18' : '#FFFFFF',
                  borderTopLeftRadius: 20,
                  borderTopRightRadius: 20,
                  paddingBottom: insets.bottom + 16,
                  paddingTop: 8,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: -4 },
                  shadowOpacity: 0.15,
                  shadowRadius: 20,
                  elevation: 10,
                },
                sheetStyle,
              ]}
            >
              {/* Handle bar */}
              <View style={{ alignItems: 'center', paddingVertical: 8 }}>
                <View
                  style={{
                    width: 36,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: isDark ? '#444' : '#D0D0D0',
                  }}
                />
              </View>

              {/* Action items */}
              {actions.map((action, index) => (
                <Pressable
                  key={action.key}
                  onPress={() => {
                    Haptics.selectionAsync();
                    action.onPress();
                  }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    paddingHorizontal: 20,
                    paddingVertical: 14,
                    backgroundColor: pressed
                      ? (isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)')
                      : 'transparent',
                  })}
                >
                  <Text style={{ fontSize: 18 }}>{action.icon}</Text>
                  <Text
                    style={{
                      fontSize: 16,
                      color: isDark ? '#F6F4E9' : '#2C2416',
                      fontWeight: '500',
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
                    ? (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)')
                    : (isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)'),
                  alignItems: 'center',
                })}
              >
                <Text
                  style={{
                    fontSize: 16,
                    color: isDark ? '#A8A28E' : '#8B7D5B',
                    fontWeight: '600',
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
  );
}
```

- [x] **Step 2: Verify the file compiles**

```bash
npx tsc --noEmit components/chat/ChatContextMenu.tsx 2>&1 | head -10
```

Expected: No errors.

---

### Task 8: Refactor ChatMessage.tsx with Reanimated and new components

**Files:**
- Modify: `components/chat/ChatMessage.tsx`

- [x] **Step 1: Replace imports and add new state management**

Replace the existing imports at the top of `ChatMessage.tsx` with:

```typescript
import { useState, useCallback } from 'react';
import { Alert, Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { ChatMessage } from '@/src/stores/chatStore';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ThinkingBubble } from './ThinkingBubble';
import { ThinkingCollapsed } from './ThinkingCollapsed';
import { ThinkingExpanded } from './ThinkingExpanded';
import { StreamingGlow } from './StreamingGlow';
import { ChatContextMenu, type ContextMenuAction } from './ChatContextMenu';
import * as Clipboard from 'expo-clipboard';
import * as Speech from 'expo-speech';
```

- [x] **Step 2: Add streaming thinking/response state logic**

Replace the `isStreaming` check with the new thinking-aware logic. Find line ~180 `const isStreaming = message.content === '';` and replace with:

```typescript
  // Streaming states
  const isStreamingThinking = message.isStreamingThinking === true;
  const isStreamingResponse = message.isStreamingResponse === true || 
    (message.content === '' && !isStreamingThinking);
  const hasThinking = !!(message.thinking && message.thinking.length > 0);

  // Context menu state
  const [menuVisible, setMenuVisible] = useState(false);
  const [thinkingExpanded, setThinkingExpanded] = useState(false);
```

- [x] **Step 3: Replace the assistant message bubble rendering**

Replace the assistant message bubble section (from ~line 210 to ~line 250) with the new rendering that includes ThinkingBubble, ThinkingCollapsed, ThinkingExpanded, and StreamingGlow:

```typescript
  // ── Assistant (Aliw) message ──
  const isConsecutiveAssistant = previousRole === 'assistant';
  const showName = !isConsecutiveAssistant;
  const marginTop = isConsecutiveAssistant ? 4 : 10;

  // Context menu actions builder
  const buildContextActions = useCallback((): ContextMenuAction[] => {
    const rawContent = message.displayContent ?? message.content;
    const plainText = rawContent
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/`(.+?)`/g, '$1')
      .replace(/\[TOOL_CALL.*?\[\/TOOL_CALL\]/g, '')
      .replace(/^> /gm, '')
      .replace(/^#+\s+/gm, '')
      .trim();

    const actions: ContextMenuAction[] = [
      {
        key: 'copy',
        label: 'Copy Text',
        icon: '📋',
        onPress: () => { Clipboard.setStringAsync(plainText); setMenuVisible(false); },
      },
      {
        key: 'read-aloud',
        label: 'Read Aloud',
        icon: '🔊',
        onPress: () => { Speech.speak(plainText, { language: 'en-US', rate: 0.85 }); setMenuVisible(false); },
      },
      {
        key: 'report',
        label: 'Report Issue',
        icon: '⚠️',
        onPress: () => {
          setMenuVisible(false);
          Alert.alert('Thank you', 'This message has been flagged for review.');
        },
      },
    ];

    return actions;
  }, [message]);

  const handleLongPress = useCallback(() => {
    setMenuVisible(true);
  }, []);

  return (
    <>
      <Pressable onLongPress={handleLongPress} delayLongPress={500}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          <View className="px-4 items-start" style={{ marginTop }}>
            {/* Name row */}
            {showName && (
              <View className="mb-1.5">
                <Text className="text-[11px] text-text-secondary font-sans">
                  Aliw
                </Text>
              </View>
            )}

            {/* Message bubble */}
            <View style={{ maxWidth: width * 0.82 }}>
              <StreamingGlow isStreaming={isStreamingResponse}>
                <View
                  className="p-4 overflow-hidden"
                  style={{
                    backgroundColor: isDark ? '#171714' : '#FFFFFF',
                    borderTopLeftRadius: 6,
                    borderTopRightRadius: 20,
                    borderBottomLeftRadius: 20,
                    borderBottomRightRadius: 20,
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 3 },
                    shadowOpacity: isDark ? 0.25 : 0.08,
                    shadowRadius: 14,
                    elevation: isDark ? 4 : 2,
                  }}
                >
                  {/* Thinking phase */}
                  {isStreamingThinking && (
                    <ThinkingBubble previewText={message.thinking ?? ''} />
                  )}

                  {/* Thinking collapsed chip */}
                  {!isStreamingThinking && hasThinking && !thinkingExpanded && (
                    <ThinkingCollapsed onPress={() => setThinkingExpanded(true)} />
                  )}

                  {/* Thinking expanded */}
                  {!isStreamingThinking && hasThinking && thinkingExpanded && (
                    <ThinkingExpanded
                      thinkingText={message.thinking ?? ''}
                      onCollapse={() => setThinkingExpanded(false)}
                    />
                  )}

                  {/* Response content */}
                  {!isStreamingThinking && message.content !== '' && (
                    <View style={[
                      (hasThinking || isStreamingResponse) && { marginTop: 8 },
                    ]}>
                      <MarkdownRenderer content={message.content} />
                    </View>
                  )}

                  {/* Empty streaming placeholder (before first token arrives) */}
                  {!isStreamingThinking && message.content === '' && (
                    <ThinkingBubble previewText="" />
                  )}
                </View>
              </StreamingGlow>
            </View>

            <Text className="text-[11px] text-text-secondary mt-1.5 font-sans">
              {timestamp}
            </Text>
          </View>
        </Animated.View>
      </Pressable>

      {/* Context menu */}
      <ChatContextMenu
        visible={menuVisible}
        actions={buildContextActions()}
        onClose={() => setMenuVisible(false)}
      />
    </>
  );
```

- [x] **Step 4: Replace the entry animation with Reanimated**

Replace the `useEffect` entry animation block (~lines 115-140) with:

```typescript
  // ── Entry animation ──
  // Only animate recent messages (last 2)
  const shouldAnimateEntry = totalMessages !== undefined && index !== undefined
    && index >= (totalMessages - 2);

  const entryScale = useSharedValue(shouldAnimateEntry ? 0.97 : 1);
  const entryOpacity = useSharedValue(shouldAnimateEntry ? 0 : 1);
  const entryTranslateY = useSharedValue(shouldAnimateEntry ? 12 : 0);

  if (shouldAnimateEntry) {
    entryScale.value = withSpring(1, { damping: 15, stiffness: 120 });
    entryOpacity.value = withSpring(1, { damping: 15, stiffness: 120 });
    entryTranslateY.value = withSpring(0, { damping: 15, stiffness: 120 });
  }

  const entryStyle = useAnimatedStyle(() => ({
    opacity: entryOpacity.value,
    transform: [
      { scale: entryScale.value },
      { translateY: entryTranslateY.value },
    ],
  }));
```

Update the `return` to use `entryStyle` on the `Animated.View`:

```typescript
  return (
    <>
      <Pressable onLongPress={handleLongPress} delayLongPress={500}>
        <Animated.View style={entryStyle}>
```

- [x] **Step 5: Remove the old StreamingPlaceholder, handleLongPress, and unused code**

Remove:
- The old `StreamingPlaceholder` function definition (lines ~310-325)
- The old `handleLongPress` function (lines ~40-110)
- The standalone `streamingPlaceholder` if-condition block
- All `fadeAnim` and `slideAnim` Animated.Value references (the old `useRef` Animated API)
- The `Animated` import from 'react-native' (keep only the `Animated` from 'reanimated')

- [x] **Step 6: Verify the file compiles**

```bash
npx tsc --noEmit components/chat/ChatMessage.tsx 2>&1 | head -20
```

Expected: No errors.

---

### Task 9: Rewrite SuggestedQuestions component

**Files:**
- Modify: `components/chat/SuggestedQuestions.tsx`

- [x] **Step 1: Create the rewritten SuggestedQuestions.tsx**

Replace the entire file contents:

```typescript
import { useMemo } from 'react';
import { Pressable, Text, View, useColorScheme } from 'react-native';
import { GlassSurface } from '@/components/glass-surface';

// ── Evergreen Question Pool ─────────────────────────────────

const EVERGREEN_POOL = [
  'How does the Bible help me grow in faith?',
  'What does Scripture say about prayer?',
  'How do I find peace in God\'s Word?',
  'What\'s a good place to start reading the Bible?',
  'How can I apply Scripture to my daily life?',
  'What does the Bible teach about love?',
];

function shuffleAndPick(pool: string[], count: number): string[] {
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

function buildPassageQuestions(
  bookName: string,
  chapter?: number,
  verse?: number,
): string[] {
  const questions: string[] = [];

  if (chapter) {
    questions.push(`What is ${bookName} ${chapter} about?`);
  } else {
    questions.push(`What is ${bookName} about?`);
  }

  if (chapter && verse) {
    questions.push(`Explain ${bookName} ${chapter}:${verse} in context`);
  }

  questions.push(`What's the main message of ${bookName}?`);

  return questions;
}

// ── Props ──────────────────────────────────────────────────

interface SuggestedQuestionsProps {
  /** Book name for passage-specific questions (from route params or verseStore) */
  bookName?: string;
  /** Chapter number for passage-specific questions */
  chapter?: number;
  /** Verse number for passage-specific questions */
  verse?: number;
  onQuestionTap: (question: string) => void;
}

// ── Component ──────────────────────────────────────────────

export function SuggestedQuestions({
  bookName,
  chapter,
  verse,
  onQuestionTap,
}: SuggestedQuestionsProps) {
  const scheme = useColorScheme() ?? 'light';
  const isDark = scheme === 'dark';

  // Generate questions (memoized — re-randomize only when context changes)
  const sections = useMemo(() => {
    const result: { label?: string; questions: string[] }[] = [];

    // Passage-specific section (only when bookName is provided)
    if (bookName) {
      const passageQuestions = buildPassageQuestions(bookName, chapter, verse);
      result.push({
        label: 'About this passage',
        questions: passageQuestions,
      });
    }

    // Evergreen section (always shown)
    result.push({
      label: bookName ? 'Explore Scripture' : undefined,
      questions: shuffleAndPick(EVERGREEN_POOL, 3),
    });

    return result;
  }, [bookName, chapter, verse]);

  return (
    <View className="px-4 pb-4">
      {sections.map((section, sIdx) => (
        <View key={sIdx} className={sIdx > 0 ? 'mt-4' : ''}>
          {/* Section label */}
          {section.label && (
            <Text
              className="text-[11px] font-sans uppercase tracking-wider mb-2 px-1"
              style={{ color: isDark ? '#6B6550' : '#A09880' }}
            >
              {section.label}
            </Text>
          )}

          {/* Question pills */}
          <View className="gap-2">
            {section.questions.map((question, qIdx) => (
              <Pressable
                key={qIdx}
                onPress={() => onQuestionTap(question)}
                className="active:opacity-80"
              >
                <GlassSurface variant="panel" className="px-4 py-3 rounded-xl">
                  <Text className="text-sm text-text-primary font-sans leading-[1.4]">
                    {question}
                  </Text>
                </GlassSurface>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
```

- [x] **Step 2: Verify the file compiles**

```bash
npx tsc --noEmit components/chat/SuggestedQuestions.tsx 2>&1 | head -10
```

Expected: No errors.

---

### Task 10: Wire everything in chat.tsx — context passing and final integration

**Files:**
- Modify: `app/chat.tsx`

- [x] **Step 1: Pass context to SuggestedQuestions**

Find the `SuggestedQuestions` usage in the `ListHeaderComponent` (around line 390). Currently it passes `isVerseContext={!!verseContextLine}`. Replace both instances with the new props:

```typescript
          ListHeaderComponent={
            showWelcome ? (
              <>
                <WelcomeCard contextMessage={contextMessage} />
                <SuggestedQuestions
                  bookName={decodedBookName || undefined}
                  chapter={chapterNum || undefined}
                  verse={verseNum || undefined}
                  onQuestionTap={handleQuestionTap}
                />
              </>
            ) : showVerseQuestions ? (
              <SuggestedQuestions
                bookName={decodedBookName || undefined}
                chapter={chapterNum || undefined}
                verse={verseNum || undefined}
                onQuestionTap={handleQuestionTap}
              />
            ) : null
          }
```

- [x] **Step 2: Update orphaned streaming recovery to detect thinking state**

Find the orphan recovery effect (around line 350). Extend the detection to cover `isStreamingThinking`:

```typescript
      const orphaned = state.messages.find(
        (m) => m.role === 'assistant' &&
          (m.content === '' || m.isStreamingThinking === true)
      );
```

- [x] **Step 3: Remove TypingIndicator import and usage**

Remove the import:
```typescript
// DELETE this line:
import { TypingIndicator } from '@/components/chat/TypingIndicator';
```

Remove the `ListFooterComponent` block (around line 410):
```typescript
// DELETE this block:
              {isLoading && !messages.some((m) => m.role === 'assistant' && m.content === '') && (
                <TypingIndicator />
              )}
```

- [x] **Step 4: Verify the file compiles**

```bash
npx tsc --noEmit app/chat.tsx 2>&1 | head -20
```

Expected: No errors or only pre-existing errors.

---

### Task 11: Cleanup — Remove TypingIndicator, adjust WelcomeCard

**Files:**
- Delete: `components/chat/TypingIndicator.tsx`
- Modify: `components/chat/WelcomeCard.tsx`

- [x] **Step 1: Delete TypingIndicator.tsx**

```bash
rm components/chat/TypingIndicator.tsx
```

- [x] **Step 2: Adjust WelcomeCard subtitle spacing**

In `WelcomeCard.tsx`, the subtitle section currently has `mt-5`. Ensure it doesn't collide with the new SuggestedQuestions spacing:

```typescript
      {/* Subtitle */}
      <Text className="text-[15px] text-text-secondary font-sans leading-[1.5] mt-5 mb-2 text-center max-w-[300px] mx-auto">
```

The only change is adding `mb-2` to give breathing room before the questions section.

- [x] **Step 3: Final TypeScript check**

```bash
npx tsc --noEmit 2>&1 | grep -E "error TS" | head -20
```

Expected: No new errors beyond any pre-existing ones.

---

### Task 12: Final verification

**Files:** All touched files

- [x] **Step 1: Run lint check**

```bash
npx eslint components/chat/ app/chat.tsx src/services/ai/llamaRnService.ts src/services/ai/onDeviceService.ts src/stores/chatStore.ts --max-warnings 0 2>&1 | tail -20
```

- [x] **Step 2: Verify all imports resolve**

```bash
npx tsc --noEmit 2>&1 | grep "Cannot find module" | head -10
```

Expected: No "Cannot find module" errors.

- [x] **Step 3: Visual checklist**

Run the app and verify:
1. Start a chat with Qwen on-device model
2. Confirm thinking preview line appears during `<think>` phase with animated dots
3. Confirm "Show thinking" chip appears after `</think>`
4. Tap "Show thinking" — confirm full thinking text expands with animation
5. Long press a message — confirm custom context menu springs up
6. On welcome screen — confirm context-aware questions appear (if verse context) + evergreen questions
7. Confirm streaming bubble has subtle golden glow that fades on completion

- [x] **Step 4: Commit all changes**

```bash
git add -A
git commit -m "feat: polish chat bubbles with thinking display, Reanimated animations, custom context menu, and context-aware suggested questions"
```
