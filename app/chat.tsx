import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Alert,
  View,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  AppState,
  type AppStateStatus,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';

import { ChatHeader } from '@/components/chat/ChatHeader';
import { ChatMessageItem } from '@/components/chat/ChatMessage';
import { ChatInput } from '@/components/chat/ChatInput';
import { ContextWarning } from '@/components/chat/ContextWarning';
import { WelcomeCard } from '@/components/chat/WelcomeCard';
import { SuggestedQuestions } from '@/components/chat/SuggestedQuestions';
import { ErrorMessage, type ErrorAction } from '@/components/chat/ErrorMessage';
import {
  useChatStore,
  getMessagesForAI,
  buildDynamicContext,
} from '@/src/stores/chatStore';
import type { ChatMessage } from '@/src/stores/chatStore';
import {
  buildSystemPrompt,
  sanitizeUserMessage,
  buildVerseContextPrompt,
  buildExplainAutoSendPrompt,
  buildLocalSystemPrompt,
} from '@/src/services/ai/prompts';
import { sendCloudAIRequest } from '@/src/services/ai/cloudAI';
import type { AIMessage } from '@/src/services/ai/types';
import {
  streamOnDeviceInference,
  isOnDeviceAvailable,
  getActiveBackend,
  loadOnDeviceModel,
} from '@/src/services/ai/onDeviceService';
import { useSettingsStore } from '@/src/stores/settingsStore';
import { GlassSurface } from '@/components/glass-surface';
import { useColorScheme } from '@/hooks/use-color-scheme';

async function sendOnDeviceRequest(
  messages: AIMessage[],
  onChunk: (text: string) => void,
): Promise<string> {
  const ON_DEVICE_TIMEOUT_MS = 45_000;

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

    // Extract system prompt and convert remaining messages
    const systemMessage = messages.find((m) => m.role === 'system');
    const nonSystemMessages = messages.filter((m) => m.role !== 'system');
    const systemPrompt = systemMessage?.content ?? '';

    // Load the model context (for llama.rn this calls initLlama)
    await loadOnDeviceModel();

    // Race inference against timeout
    const inferencePromise = streamOnDeviceInference(
      nonSystemMessages,
      systemPrompt,
      onChunk,
    );

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error('On-device inference timed out. Try again or shorten your message.')),
        ON_DEVICE_TIMEOUT_MS,
      ),
    );

    const result = await Promise.race([inferencePromise, timeoutPromise]);

    return result;
  } catch (err: any) {
    // Prefix on-device errors so they can never be confused with cloud errors.
    // Cloud errors use HTTP status codes (401, 403, etc.) and “API key” —
    // we never want those patterns to match on-device failures.
    const rawMessage = err instanceof Error ? err.message : String(err ?? 'Unknown error');

    // If the raw message already contains a cloud-specific pattern (unlikely
    // for on-device), rewrite it so it won't accidentally trigger the
    // “API key rejected” handler.
    if (rawMessage.includes('401') || rawMessage.includes('403') || rawMessage.includes('API key')) {
      throw new Error(`On-device inference failed: ${rawMessage.replace(/401|403|API key/gi, (match) => {
        if (match === '401') return 'auth-error-401';
        if (match === '403') return 'auth-error-403';
        return 'authentication-key';
      })}`);
    }

    // Re-throw with a prefix so the catch block in sendAIRequest can
    // distinguish on-device errors from cloud errors.
    throw new Error(`[on-device] ${rawMessage}`);
  }
}

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    context?: string;
    bookName?: string;
    chapter?: string;
    verse?: string;
    text?: string;
  }>();

  const messages = useChatStore((s) => s.messages);
  const isLoading = useChatStore((s) => s.isLoading);
  const error = useChatStore((s) => s.error);
  const addMessage = useChatStore((s) => s.addMessage);
  const updateMessageContent = useChatStore((s) => s.updateMessageContent);
  const setLoading = useChatStore((s) => s.setLoading);
  const setError = useChatStore((s) => s.setError);
  const [errorActions, setErrorActions] = useState<ErrorAction[]>([]);
  const resetConversation = useChatStore((s) => s.resetConversation);

  const aiEnabled = useSettingsStore((s) => s.ai.enabled);
  const cloudAI = useSettingsStore((s) => s.ai.cloudAI);
  const aiMode = useSettingsStore((s) => s.ai.mode);

  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const initialParamsHandledRef = useRef(false);
  const [toolExecuting] = useState(false);

  const flatListRef = useRef<FlatList<ChatMessage>>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Decode and validate params
  const decodedBookName = decodeURIComponent(params.bookName ?? '');
  const decodedChapter = decodeURIComponent(params.chapter ?? '');
  const decodedVerse = decodeURIComponent(params.verse ?? '');
  const decodedText = decodeURIComponent(params.text ?? '');

  const sanitizedText = decodedText
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .slice(0, 500);

  const context = params.context;
  const chapterNum = parseInt(decodedChapter, 10) || 0;
  const verseNum = parseInt(decodedVerse, 10) || 0;

  const verseContextLine =
    decodedBookName && chapterNum > 0
      ? verseNum > 0
        ? `Looking at ${decodedBookName} ${chapterNum}:${verseNum}`
        : `Looking at ${decodedBookName} ${chapterNum}`
      : undefined;

  const contextMessage = verseContextLine
    ? `Looking at ${decodedBookName} ${chapterNum}:${verseNum}`
    : undefined;

  /**
   * Core AI request — sends messages to the cloud AI and handles streaming.
   * Does NOT add a user message — callers must do that separately.
   */
  const sendAIRequest = useCallback(async () => {
    if (!aiEnabled) return;
    if (isLoading) return;

    // Create a fresh AbortController for this request
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);
    setErrorActions([]);

    const assistantId = (Date.now() + 2).toString();
    let currentContent = '';

    let usedOnDevice = false;

    // Add placeholder assistant message for streaming
    addMessage({
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      isStreamingResponse: true,
    });

    try {
      const dynamicContext = buildDynamicContext(verseContextLine);
      const systemPrompt = buildSystemPrompt(dynamicContext);
      const localSystemPrompt = buildLocalSystemPrompt(dynamicContext);

      const allMessages = getMessagesForAI(
        [...useChatStore.getState().messages],
        2_048,
        100,
      );

      const request = {
        messages: [
          { role: 'system' as const, content: systemPrompt },
          ...allMessages,
        ],
        maxTokens: 1024,
        temperature: 0.7,  // conservative for Bible study — lower than the 1.0 recommended for general tasks
        stream: true,
        signal: controller.signal,
        onChunk: (text: string) => {
          currentContent = text;
          updateMessageContent(assistantId, text);
        },
      };

      let finalText: string;

      if (aiMode === 'on-device') {
        // On-device inference path
        usedOnDevice = true;
        finalText = await sendOnDeviceRequest(
          [
            { role: 'system' as const, content: localSystemPrompt },
            ...allMessages,
          ],
          (text: string) => {
            currentContent = text;
            updateMessageContent(assistantId, text);
          }
        );
      } else {
        // Cloud AI path
        if (!cloudAI) {
          throw new Error(
            'Cloud AI is not configured. Please set it up in Settings.'
          );
        }

        const response = await sendCloudAIRequest(request, cloudAI);
        finalText = response.text || currentContent;
      }

      if (!finalText || finalText.trim().length === 0) {
        throw new Error(
          "I'm having trouble understanding. Could you rephrase that?"
        );
      }

      // Update with final text
      updateMessageContent(assistantId, finalText);
      Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success
      );
      // Ensure isStreamingResponse is false after completion/failure
      const state = useChatStore.getState();
      const updated = state.messages.map((m) =>
        m.id === assistantId ? { ...m, isStreamingResponse: false } : m
      );
      useChatStore.setState({ messages: updated });
    } catch (err) {
      // If this was a user-initiated cancel, handleStop already cleaned up — just return
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }

      // Remove the placeholder assistant message on error
      const state = useChatStore.getState();
      const filtered = state.messages.filter((m) => m.id !== assistantId);
      useChatStore.setState({ messages: filtered });

      const errorMessage =
        err instanceof Error ? err.message : 'Unknown error';
      let displayError = errorMessage;
      let actions: ErrorAction[] = [];

      // Strip the [on-device] prefix from displayed messages
      const cleanMessage = errorMessage.replace(/^\[on-device\] /, '');
      // Determine if this was an on-device error (by prefix or by aiMode)
      const isOnDeviceError = errorMessage.startsWith('[on-device]') || usedOnDevice;

      if (isOnDeviceError) {
        // On-device error patterns — these should never show
        // cloud-specific messages like "API key rejected."
        if (
          cleanMessage.includes('This device does not support Apple Intelligence') ||
          cleanMessage.includes('DEVICE_NOT_SUPPORTED') ||
          (cleanMessage.includes('device does not support') && cleanMessage.includes('Apple Intelligence'))
        ) {
          displayError = 'This device does not support Apple Intelligence. You can use llama.rn instead — download it in Settings.';
          actions = [
            { type: 'open-settings', label: 'Open Settings' },
            { type: 'switch-cloud', label: 'Use Cloud AI' },
          ];
        } else if (
          cleanMessage.includes('not supported') ||
          cleanMessage.includes('not available')
        ) {
          displayError = 'On-device AI is not available right now. Try again or switch to Cloud AI in Settings.';
          actions = [{ type: 'open-settings', label: 'Open Settings' }];
        } else if (
          cleanMessage.includes('not downloaded')
        ) {
          displayError = 'On-device AI needs to download a model first. Download it in Settings.';
          actions = [{ type: 'open-settings', label: 'Open Settings' }];
        } else if (
          cleanMessage.includes('out of memory') ||
          cleanMessage.includes('OOM')
        ) {
          displayError = 'Your device ran out of memory. Try closing other apps or use Cloud AI.';
          actions = [{ type: 'switch-cloud', label: 'Use Cloud AI' }];
        } else if (
          cleanMessage.includes('not loaded') ||
          cleanMessage.includes('Inference failed')
        ) {
          // Show the actual error so the user (and developer) can see what failed
          displayError = cleanMessage;
          actions = [
            { type: 'open-settings', label: 'Open Settings' },
            { type: 'switch-cloud', label: 'Use Cloud AI' },
          ];
        }
      } else {
        // Cloud AI error patterns
        if (
          errorMessage.includes('Network') ||
          errorMessage.includes('fetch') ||
          errorMessage.includes('internet')
        ) {
          displayError =
            'No internet connection. Please check your network and try again.';
        } else if (
          errorMessage.includes('401') ||
          errorMessage.includes('403') ||
          errorMessage.includes('API key')
        ) {
          displayError =
            'API key rejected. Please update your API key in Settings.';
        } else if (
          errorMessage.includes('429') ||
          errorMessage.includes('rate limit')
        ) {
          const retryMatch = errorMessage.match(
            /retry[- ]?after[: ]\s*(\d+)/i
          );
          if (retryMatch) {
            const seconds = parseInt(retryMatch[1], 10);
            displayError = `Rate limited. Please wait ${seconds} seconds before trying again.`;
          } else {
            displayError =
              'Too many requests. Please wait a moment and try again.';
          }
        } else if (
          errorMessage.includes('529') ||
          errorMessage.includes('overloaded')
        ) {
          displayError =
            'The AI service is currently overloaded. Please try again shortly.';
        }
      }

      setError(displayError);
      setErrorActions(actions);
      Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Error
      );
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  }, [
    aiEnabled,
    isLoading,
    addMessage,
    updateMessageContent,
    setLoading,
    setError,
    cloudAI,
    aiMode,
    verseContextLine,
  ]);

  /**
   * Send a new user message and trigger AI response.
   */
  const handleSend = useCallback(
    async (inputText: string) => {
      if (!aiEnabled) return;
      if (isLoading) return;

      const sanitized = sanitizeUserMessage(inputText);
      if (!sanitized.trim()) return;

      const userMessage: ChatMessage = {
        id: Date.now().toString(),
        role: 'user',
        content: sanitized,
        timestamp: new Date().toISOString(),
      };
      addMessage(userMessage);

      // Trigger AI request
      await sendAIRequest();
    },
    [aiEnabled, isLoading, addMessage, sendAIRequest]
  );

  // Handle initial route params once
  useEffect(() => {
    if (initialParamsHandledRef.current) return;
    if (!aiEnabled) return;

    let cancelled = false;
    let deferredTimer: ReturnType<typeof setTimeout> | null = null;

    try {
    if (
      context === 'explain' &&
      decodedBookName &&
      chapterNum > 0 &&
      sanitizedText
    ) {
      const prompt = buildExplainAutoSendPrompt(
        decodedBookName,
        chapterNum,
        sanitizedText,
        verseNum || undefined
      );

      // Add a styled action message (raw prompt hidden, nice card shown)
      addMessage({
        id: Date.now().toString(),
        role: 'user',
        content: prompt,
        timestamp: new Date().toISOString(),
        action: {
          type: 'explain',
          bookName: decodedBookName,
          chapter: chapterNum,
          verse: verseNum || undefined,
          verseText: sanitizedText,
        },
      });

      // Defer AI request to let navigation transition settle.
      // Firing heavy inference immediately during navigation can
      // crash the native thread (especially with on-device models).
      deferredTimer = setTimeout(() => {
        if (!cancelled) {
          sendAIRequest();
        }
      }, 500);
      initialParamsHandledRef.current = true;
    } else if (
      context === 'verse' &&
      decodedBookName &&
      chapterNum > 0 &&
      verseNum > 0
    ) {
      const prompt = buildVerseContextPrompt(
        decodedBookName,
        chapterNum,
        verseNum,
        sanitizedText
      );

      // Add a styled action message (raw prompt hidden, nice card shown)
      addMessage({
        id: Date.now().toString(),
        role: 'user',
        content: prompt,
        timestamp: new Date().toISOString(),
        action: {
          type: 'verse_context',
          bookName: decodedBookName,
          chapter: chapterNum,
          verse: verseNum,
          verseText: sanitizedText,
        },
      });

      initialParamsHandledRef.current = true;
    } else {
      initialParamsHandledRef.current = true;
    }
    } catch {
      // If component unmounts during transition or params are malformed,
      // silently fail rather than crashing.
      initialParamsHandledRef.current = true;
    }

    return () => {
      cancelled = true;
      if (deferredTimer) clearTimeout(deferredTimer);
    };
  }, [
    context,
    decodedBookName,
    chapterNum,
    verseNum,
    sanitizedText,
    aiEnabled,
    addMessage,
    sendAIRequest,
  ]);

  const handleStop = useCallback(() => {
    // Abort the in-flight request
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);

    // Remove the in-progress assistant placeholder message
    const state = useChatStore.getState();
    const cleaned = state.messages.filter(
      (m) => !(m.role === 'assistant' && m.content === '')
    );
    useChatStore.setState({ messages: cleaned });

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [setLoading]);

  const handleReset = useCallback(() => {
    Alert.alert(
      'Reset Conversation',
      'Are you sure you want to clear this conversation?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            resetConversation();
          },
        },
      ]
    );
  }, [resetConversation]);

  const renderMessage = useCallback(
    ({ item, index }: { item: ChatMessage; index: number }) => {
      if (item.role === 'system') return null;
      const filteredMessages = messages.filter((m) => m.role !== 'system');
      const previousRole = index > 0 ? filteredMessages[index - 1]?.role : null;
      return (
        <ChatMessageItem
          message={item}
          index={index}
          totalMessages={filteredMessages.length}
          previousRole={previousRole}
        />
      );
    },
    [messages]
  );

  useEffect(() => {
    if (messages.length > 0 && flatListRef.current) {
      flatListRef.current.scrollToEnd({ animated: true });
    }
  }, [messages.length]);

  useEffect(() => {
    if (flatListRef.current) {
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isLoading, error]);

  // Orphaned streaming recovery — clean up stuck "thinking…" states
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState !== 'active') return;

      const state = useChatStore.getState();
      const orphaned = state.messages.find(
        (m) => m.role === 'assistant' &&
          m.content === ''
      );

      if (orphaned && !state.isLoading) {
        // Orphan confirmed — remove the placeholder
        const cleaned = state.messages.filter((m) => m.id !== orphaned.id);
        useChatStore.setState({ messages: cleaned });
        setError('Aliw\u2019s response was interrupted. Please ask again.');
      } else if (orphaned && state.isLoading) {
        // Still loading — wait and re-check
        const timer = setTimeout(() => {
          const recheck = useChatStore.getState();
          const stillOrphaned = recheck.messages.find(
            (m) => m.role === 'assistant' &&
              m.content === ''
          );
          if (stillOrphaned && !recheck.isLoading) {
            const cleaned = recheck.messages.filter((m) => m.id !== stillOrphaned.id);
            useChatStore.setState({ messages: cleaned });
            setError('Aliw\u2019s response was interrupted. Please ask again.');
          }
        }, 3000);
        return () => clearTimeout(timer);
      }
    };

    // Run on mount
    handleAppStateChange('active');

    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showWelcome = messages.length === 0 && !isLoading;
  const showVerseQuestions =
    context === 'verse' && messages.length <= 1;

  /**
   * Retry the last failed request without duplicating the user message.
   */
  const handleRetry = useCallback(() => {
    if (error) {
      sendAIRequest();
    }
  }, [error, sendAIRequest]);

  const handleQuestionTap = useCallback(
    (question: string) => {
      handleSend(question);
    },
    [handleSend]
  );

  if (!aiEnabled) {
    return (
      <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
        <ChatHeader onBack={() => router.back()} onReset={() => {}} />
        <View className="flex-1 items-center justify-center px-6">
          <GlassSurface variant="panel" className="p-6 w-full items-center">
            <Text className="text-xl text-text-primary font-serif text-center mb-2">
              Aliw is disabled
            </Text>
            <Text className="text-sm text-text-secondary font-sans text-center mb-6">
              Enable AI in Settings to start chatting with Aliw, your Bible
              companion.
            </Text>
            <Pressable
              onPress={() => router.push('/settings')}
              className="px-6 py-3 rounded-full active:opacity-80"
              style={{
                backgroundColor: isDark ? '#D4A017' : '#8A7000',
              }}
            >
              <Text
                className="text-sm font-sans font-bold"
                style={{
                  color: isDark ? '#1A1A14' : '#FFFFFF',
                }}
              >
                Go to Settings
              </Text>
            </Pressable>
          </GlassSurface>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      <LinearGradient
        colors={
          isDark
            ? ['#1A1F2E', '#0F0F0B']
            : ['#E0E6F0', '#FBFBF6']
        }
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 0,
        }}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
        style={{ zIndex: 1 }}
      >
        <ChatHeader onBack={() => router.back()} onReset={handleReset} />

        <FlatList
          ref={flatListRef}
          data={messages.filter((m) => m.role !== 'system')}
          renderItem={renderMessage}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 16 }}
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
          ListFooterComponent={
            <>
              {toolExecuting && isLoading && (
                <View className="mx-4 my-2">
                  <Text className="text-xs text-text-secondary font-sans italic text-center">
                    Aliw is looking up Scripture…
                  </Text>
                </View>
              )}
              {error && (
                <ErrorMessage message={error} onRetry={handleRetry} actions={errorActions.length > 0 ? errorActions : undefined} />
              )}
            </>
          }
        />

        <ContextWarning
          systemPrompt={
            aiMode === 'on-device'
              ? buildLocalSystemPrompt(buildDynamicContext(verseContextLine))
              : buildSystemPrompt(buildDynamicContext(verseContextLine))
          }
          maxContext={aiMode === 'on-device' ? 8192 : undefined}
        />

        <ChatInput onSend={handleSend} disabled={isLoading} isStreaming={isLoading} onStop={handleStop} />
      </KeyboardAvoidingView>
    </View>
  );
}
