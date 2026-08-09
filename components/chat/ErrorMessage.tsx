import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { GlassSurface } from '@/components/glass-surface';

export type ErrorAction = {
  type: 'open-settings' | 'switch-cloud' | 'retry';
  label: string;
};

interface ErrorMessageProps {
  message: string;
  onRetry?: () => void;
  actions?: ErrorAction[];
}

export function ErrorMessage({ message, onRetry, actions }: ErrorMessageProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const handleAction = (action: ErrorAction) => {
    if (action.type === 'open-settings') {
      // Navigate to settings — this will be wired by the parent
      const { router } = require('expo-router');
      router.push('/settings');
    } else if (action.type === 'switch-cloud') {
      // Switch AI mode to cloud — this will be wired by the parent
      const { useSettingsStore } = require('@/src/stores/settingsStore');
      useSettingsStore.getState().setAIMode('cloud');
    } else if (action.type === 'retry') {
      onRetry?.();
    }
  };

  return (
    <View className="mx-4 my-2">
      <GlassSurface variant="chrome" className="px-4 py-3 rounded-xl">
        <View className="flex-row items-start gap-2">
          <Ionicons
            name="alert-circle"
            size={20}
            color={isDark ? '#EF4444' : '#DC2626'}
          />
          <View className="flex-1">
            <Text
              className="text-sm font-sans"
              style={{ color: isDark ? '#EF4444' : '#DC2626' }}
            >
              {message}
            </Text>
            {actions && actions.length > 0 && (
              <View className="flex-row gap-2 mt-2">
                {actions.map((action) => (
                  <Pressable
                    key={action.type}
                    onPress={() => handleAction(action)}
                    className="px-3 py-1.5 rounded-lg active:opacity-80"
                    style={{ backgroundColor: isDark ? 'rgba(239,68,68,0.15)' : '#FEE2E2' }}
                  >
                    <Text
                      className="text-xs font-sans font-bold"
                      style={{ color: isDark ? '#EF4444' : '#DC2626' }}
                    >
                      {action.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          {onRetry && (!actions || actions.length === 0) && (
            <Pressable
              onPress={onRetry}
              className="px-3 py-1 rounded-lg active:opacity-80"
              style={{ backgroundColor: isDark ? 'rgba(239,68,68,0.15)' : '#FEE2E2' }}
            >
              <Text
                className="text-sm font-sans font-bold"
                style={{ color: isDark ? '#EF4444' : '#DC2626' }}
              >
                Retry
              </Text>
            </Pressable>
          )}
        </View>
      </GlassSurface>
    </View>
  );
}
