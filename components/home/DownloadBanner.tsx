import { useEffect, useRef } from 'react';
import { Pressable, Text, View, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useDownloadStore } from '@/src/stores/downloadStore';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { formatBytes } from '@/src/services/ai/modelManager';

function getBackendLabel(backend: 'gemma' | 'qwen' | 'llama-rn' | null): string {
  if (backend === 'gemma') return 'Gemma 4 E2B';
  if (backend === 'qwen' || backend === 'llama-rn') return 'Qwen3.5 0.8B';
  return 'Model';
}

export function DownloadBanner() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const phase = useDownloadStore((s) => s.phase);
  const activeBackend = useDownloadStore((s) => s.activeBackend);
  const fraction = useDownloadStore((s) => s.fraction);
  const bytesPerSecond = useDownloadStore((s) => s.bytesPerSecond);
  const estimatedSecondsRemaining = useDownloadStore((s) => s.estimatedSecondsRemaining);
  const error = useDownloadStore((s) => s.error);
  const reset = useDownloadStore((s) => s.reset);

  const autoDismissRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-dismiss on ready
  useEffect(() => {
    if (phase === 'ready') {
      autoDismissRef.current = setTimeout(() => {
        reset();
      }, 3000);
    }
    return () => {
      if (autoDismissRef.current) clearTimeout(autoDismissRef.current);
    };
  }, [phase, reset]);

  // Don't render when idle
  if (phase === 'idle') return null;

  const backendLabel = getBackendLabel(activeBackend);
  const percent = Math.round(fraction * 100);

  const handleTap = () => {
    router.push('/settings');
  };

  // ── Phase-specific rendering ──────────────────────────

  const bgColor = phase === 'error'
    ? (isDark ? 'rgba(239,83,80,0.12)' : '#FEF2F2')
    : phase === 'ready'
    ? (isDark ? 'rgba(76,175,80,0.12)' : '#F1F8E9')
    : isDark ? 'rgba(42,42,34,0.6)' : 'rgba(232,230,216,0.7)';

  const borderColor = phase === 'error'
    ? (isDark ? 'rgba(239,83,80,0.25)' : '#FECACA')
    : phase === 'ready'
    ? (isDark ? 'rgba(76,175,80,0.25)' : '#C8E6C9')
    : isDark ? '#2A2A22' : '#E8E6D8';

  const accentColor = phase === 'error'
    ? (isDark ? '#EF5350' : '#DC2626')
    : phase === 'ready'
    ? (isDark ? '#81C784' : '#2E7D32')
    : isDark ? '#D4A017' : '#8A7000';

  return (
    <Pressable onPress={handleTap} className="px-6 mt-4 active:opacity-90">
      <View
        className="rounded-2xl p-4 border"
        style={{ backgroundColor: bgColor, borderColor }}
      >
        {/* Row: icon + text */}
        <View className="flex-row items-center gap-3">
          {/* Icon */}
          <View
            className="w-8 h-8 rounded-xl items-center justify-center"
            style={{ backgroundColor: isDark ? 'rgba(42,42,34,0.5)' : 'rgba(255,255,255,0.5)' }}
          >
            {phase === 'downloading' || phase === 'connecting' || phase === 'checking-space' ? (
              <ActivityIndicator size="small" color={accentColor} />
            ) : phase === 'verifying' ? (
              <Ionicons name="shield-checkmark-outline" size={18} color={accentColor} />
            ) : phase === 'ready' ? (
              <Ionicons name="checkmark-circle" size={18} color={accentColor} />
            ) : phase === 'error' ? (
              <Ionicons name="alert-circle" size={18} color={accentColor} />
            ) : null}
          </View>

          {/* Text */}
          <View className="flex-1">
            {phase === 'checking-space' && (
              <Text className="text-sm text-text-primary font-sans font-semibold">Checking storage…</Text>
            )}
            {phase === 'connecting' && (
              <Text className="text-sm text-text-primary font-sans font-semibold">Contacting server…</Text>
            )}
            {phase === 'downloading' && (
              <>
                <Text className="text-sm text-text-primary font-sans font-semibold">
                  {backendLabel} · {percent}%
                </Text>
                <Text className="text-xs text-text-secondary font-sans mt-0.5">
                  {bytesPerSecond > 0 ? `${formatBytes(bytesPerSecond)}/s` : ''}
                  {estimatedSecondsRemaining !== null
                    ? ` · ~${Math.floor(estimatedSecondsRemaining / 60)}m ${estimatedSecondsRemaining % 60}s left`
                    : ''}
                </Text>
              </>
            )}
            {phase === 'verifying' && (
              <Text className="text-sm text-text-primary font-sans font-semibold">Verifying download…</Text>
            )}
            {phase === 'ready' && (
              <>
                <Text className="text-sm text-text-primary font-sans font-semibold">Model ready ✓</Text>
                <Text className="text-xs text-text-secondary font-sans mt-0.5">{backendLabel}</Text>
              </>
            )}
            {phase === 'error' && error && (
              <>
                <Text className="text-sm font-sans font-semibold" style={{ color: accentColor }}>
                  {error.message}
                </Text>
                <Text className="text-xs text-text-secondary font-sans mt-0.5">Tap to open Settings</Text>
              </>
            )}
          </View>

          {/* Chevron */}
          {phase === 'error' && (
            <Ionicons name="chevron-forward" size={16} color={isDark ? '#A8A28E' : '#6B6548'} />
          )}
        </View>

        {/* Progress bar (downloading only) */}
        {phase === 'downloading' && (
          <View className="h-1 bg-bg/50 rounded-full overflow-hidden mt-3">
            <View
              className="h-full rounded-full"
              style={{
                width: `${percent}%`,
                backgroundColor: accentColor,
              }}
            />
          </View>
        )}
      </View>
    </Pressable>
  );
}
