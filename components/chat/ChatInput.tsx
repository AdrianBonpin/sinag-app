import { useState, useCallback } from 'react';
import { TextInput, Pressable, View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface ChatInputProps {
  onSend: (text: string) => void;
  disabled?: boolean;
  isStreaming?: boolean;
  onStop?: () => void;
}

export function ChatInput({ onSend, disabled, isStreaming, onStop }: ChatInputProps) {
  const [text, setText] = useState('');
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const handleSend = useCallback(() => {
    const trimmed = text.trim();
    if (trimmed && !disabled) {
      onSend(trimmed);
      setText('');
    }
  }, [text, disabled, onSend]);

  const isEmpty = text.trim().length === 0;
  const charCount = text.length;
  const showCounter = charCount > 3500;

  return (
    <View>
      <View
        className="mx-4 mb-5 px-4 py-2.5 flex-row items-center gap-3"
        style={{
          backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#FFFFFF',
          borderRadius: 28,
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#F0EBE0',
          shadowColor: isDark ? '#000' : '#8B7D5B',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: isDark ? 0.15 : 0.04,
          shadowRadius: 4,
          elevation: 2,
        }}
      >
        <TextInput
          className="flex-1 text-text-primary font-sans text-[15px] max-h-32"
          style={{
            paddingTop: 9,
            paddingBottom: 9,
            lineHeight: 22,
          }}
          placeholder="Ask anything about Scripture…"
          placeholderTextColor={isDark ? '#6B6550' : '#B5AE98'}
          multiline
          value={text}
          onChangeText={setText}
          editable={!disabled}
          returnKeyType="send"
          blurOnSubmit={false}
          onSubmitEditing={handleSend}
          textAlignVertical="center"
        />
        <Pressable
          onPress={isStreaming ? onStop : handleSend}
          disabled={(!isStreaming && (isEmpty || disabled)) || (isStreaming && !onStop)}
          className={`w-10 h-10 rounded-full items-center justify-center shrink-0 ${
            !isStreaming && (isEmpty || disabled) ? 'opacity-30' : 'active:opacity-80'
          }`}
          style={{
            backgroundColor: isStreaming
              ? isDark ? '#E53E3E' : '#DC2626'
              : isDark ? '#D4A017' : '#171409',
          }}
        >
          <Ionicons
            name={isStreaming ? 'stop' : 'arrow-up'}
            size={isStreaming ? 16 : 20}
            color={'#FFFFFF'}
          />
        </Pressable>
      </View>
      {showCounter && (
        <View className="px-6 pb-2">
          <Text
            className={`text-xs font-sans text-right ${charCount > 4000 ? 'text-red-500' : 'text-text-secondary'}`}
          >
            {charCount}/4000
          </Text>
        </View>
      )}
    </View>
  );
}
