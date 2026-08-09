import { Pressable, Text, View, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTranslationStore } from '@/src/stores/translationStore';
import { initBibleDatabase } from '@/src/services/bibleDatabase';
import type { TranslationEntry } from '@/src/types/bible';

export function BibleSection() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const translations = useTranslationStore((s) => s.translations);
  const states = useTranslationStore((s) => s.states);
  const activeId = useTranslationStore((s) => s.activeId);
  const setActive = useTranslationStore((s) => s.setActive);

  const iconColor = isDark ? '#A8A28E' : '#6B6548';
  const selectedBg = isDark ? 'rgba(212,160,23,0.15)' : 'rgba(255,222,99,0.15)';
  const selectedBorder = isDark ? '#8A7000' : '#D4A017';
  const selectedIconColor = isDark ? '#8A7000' : '#D4A017';

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleSelect = async (entry: TranslationEntry) => {
    if (entry.source === 'remote' && !states[entry.id]?.downloaded) {
      return; // Can't select a non-downloaded translation
    }
    if (activeId === entry.id) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActive(entry.id);
    try {
      await initBibleDatabase(entry.id);
    } catch (e) {
      console.error('Failed to switch Bible DB from settings:', e);
    }
  };

  const handleDownload = (entry: TranslationEntry) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Will be wired in Phase 4
    useTranslationStore.getState().download(entry.id);
  };

  const bundled = translations.filter((t) => t.source === 'bundled');
  const remote = translations.filter((t) => t.source === 'remote');

  const renderCard = (entry: TranslationEntry) => {
    const state = states[entry.id];
    const isActive = activeId === entry.id;
    const isDownloaded = entry.source === 'bundled' || state?.downloaded;
    const isDownloading = state?.downloadProgress !== undefined && state.downloadProgress < 1;
    const hasError = !!state?.downloadError;

    return (
      <View
        key={entry.id}
        className={`p-4 rounded-2xl border ${
          isActive
            ? 'border-primary'
            : 'border-border'
        }`}
        style={isActive ? {
          backgroundColor: selectedBg,
          borderColor: selectedBorder,
        } : {
          backgroundColor: isDark ? '#1A1A14' : '#FFFFFF',
        }}
      >
        {/* Name row */}
        <View className="flex-row items-center justify-between mb-1">
          <Text
            className={`text-lg font-sans font-bold ${
              isActive ? 'text-text-primary' : 'text-text-primary'
            }`}
          >
            {entry.name}
          </Text>
          {isActive && (
            <Ionicons name="checkmark-circle" size={16} color={selectedIconColor} />
          )}
        </View>

        {/* Full name + year */}
        <Text className="text-xs font-sans text-text-secondary mt-0.5">
          {entry.fullName} • {entry.year}
        </Text>

        {/* Status area */}
        {!isDownloaded && !isDownloading && (
          <Pressable
            onPress={() => handleDownload(entry)}
            className="mt-3 flex-row items-center justify-center py-2 px-3 rounded-xl active:opacity-80"
            style={{
              backgroundColor: isDark ? '#2A2A22' : '#F0EDE5',
              borderWidth: 1,
              borderColor: isDark ? '#3A3A32' : '#E8E6D8',
            }}
          >
            <Ionicons name="download-outline" size={14} color={iconColor} />
            <Text className="text-xs font-sans font-semibold text-text-secondary ml-1.5">
              Download{entry.fileSize ? ` • ${formatFileSize(entry.fileSize)}` : ''}
            </Text>
          </Pressable>
        )}

        {isDownloading && (
          <View className="mt-3">
            <View className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: isDark ? '#2A2A22' : '#E8E6D8' }}>
              <View
                className="h-full rounded-full"
                style={{
                  width: `${Math.round((state?.downloadProgress ?? 0) * 100)}%`,
                  backgroundColor: selectedBorder,
                }}
              />
            </View>
            <Text className="text-[10px] font-sans text-text-secondary mt-1 text-center">
              {Math.round((state?.downloadProgress ?? 0) * 100)}%
            </Text>
          </View>
        )}

        {hasError && !isDownloading && (
          <Text className="text-[10px] font-sans mt-2" style={{ color: isDark ? '#FC8181' : '#E53E3E' }}>
            {state?.downloadError}
          </Text>
        )}

        {/* Delete button for downloaded remote translations (not active, not downloading) */}
        {entry.source === 'remote' && isDownloaded && !isActive && !isDownloading && (
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              Alert.alert(
                'Delete Translation',
                `Remove "${entry.fullName}" from your device? You can download it again later.`,
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => useTranslationStore.getState().deleteTranslation(entry.id),
                  },
                ]
              );
            }}
            className="mt-2 flex-row items-center justify-center py-1.5 px-3 rounded-xl active:opacity-80"
            style={{
              backgroundColor: isDark ? 'rgba(183,28,28,0.15)' : '#FFF5F5',
            }}
          >
            <Ionicons name="trash-outline" size={12} color={isDark ? '#FC8181' : '#E53E3E'} />
            <Text className="text-[10px] font-sans ml-1" style={{ color: isDark ? '#FC8181' : '#E53E3E' }}>
              Delete
            </Text>
          </Pressable>
        )}

        {/* Select pressable overlay for downloaded translations */}
        {isDownloaded && !isActive && (
          <Pressable
            onPress={() => handleSelect(entry)}
            className="absolute inset-0 rounded-2xl active:opacity-80"
          />
        )}
      </View>
    );
  };

  return (
    <View className="px-6 mt-6">
      <Text className="text-lg text-text-primary font-sans font-semibold mb-4">
        Bible Translation
      </Text>

      {/* Bundled translations — always available */}
      <View className="flex-row gap-3 mb-3">
        {bundled.map(renderCard)}
      </View>

      {/* Remote translations — available for download */}
      {remote.length > 0 && (
        <>
          <Text className="text-xs text-text-secondary font-sans mb-2 mt-2">
            More translations available for download
          </Text>
          <View className="gap-3">
            {remote.map(renderCard)}
          </View>
        </>
      )}
    </View>
  );
}
