import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useChatStore, getContextUsage } from '@/src/stores/chatStore';

interface ContextWarningProps {
  systemPrompt: string;
  maxContext?: number;
}

export function ContextWarning({ systemPrompt, maxContext = 8192 }: ContextWarningProps) {
  const [dismissed, setDismissed] = useState(false);
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const messages = useChatStore((s) => s.messages);

  if (dismissed || messages.length === 0) return null;

  const usage = getContextUsage(systemPrompt, maxContext);
  if (usage.percent < 80) return null;

  return (
    <View
      className="mx-4 mb-2 px-4 py-2.5 rounded-xl flex-row items-center gap-2"
      style={{
        backgroundColor: isDark ? 'rgba(212,160,23,0.10)' : 'rgba(139,125,91,0.08)',
        borderWidth: 1,
        borderColor: isDark ? 'rgba(212,160,23,0.20)' : 'rgba(139,125,91,0.15)',
      }}
    >
      <Ionicons
        name="information-circle-outline"
        size={18}
        color={isDark ? '#D4A017' : '#8B7D5B'}
      />
      <Text
        className="flex-1 text-xs font-sans"
        style={{ color: isDark ? '#D4A017' : '#8B7D5B', lineHeight: 16 }}
      >
        Context is getting full. Older messages may be forgotten.
      </Text>
      <Pressable
        onPress={() => setDismissed(true)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons
          name="close"
          size={16}
          color={isDark ? '#A8A28E' : '#6B6548'}
        />
      </Pressable>
    </View>
  );
}
