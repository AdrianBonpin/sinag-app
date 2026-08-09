import { useEffect, useRef } from 'react';
import { Animated, AppState, Pressable, Text, View } from 'react-native';
import { Href, router } from 'expo-router';
import * as Haptics from 'expo-haptics';

import { GlassSurface } from '@/components/glass-surface';
import TagSelector from '@/components/daily-verse/TagSelector';
import { useVerseStore } from '@/src/stores/verseStore';
import { useSettingsStore } from '@/src/stores/settingsStore';
import { useTranslationStore } from '@/src/stores/translationStore';
import {
  getRandomVerse,
  initBibleDatabase,
  getVerseByReference,
} from '@/src/services/bibleDatabase';
import {
  loadVerseTags,
  getCurrentHourKey,
  getRandomVerseRefForTag,
  getRandomVerseRefAll,
  isTagDataAvailable,
} from '@/src/services/verseTagService';
import { validateTagId, type VerseTagId } from '@/src/types/verseTag';

export default function VerseCard() {
  const verse = useVerseStore((s) => s.verse);
  const bookName = useVerseStore((s) => s.bookName);
  const chapterNumber = useVerseStore((s) => s.chapterNumber);
  const activeTag = useVerseStore((s) => s.activeTag);
  const setVerse = useVerseStore((s) => s.setVerse);
  const setActiveTag = useVerseStore((s) => s.setActiveTag);
  const needsRefresh = useVerseStore((s) => s.needsRefresh);
  const activeTranslationId = useTranslationStore((s) => s.activeId);
  const rotationMode = useSettingsStore((s) => s.verseRotationMode);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Load tag mapping on first render
    loadVerseTags();
  }, []);

  const refreshVerse = async (tag: VerseTagId) => {
    // Fade out content before loading
    Animated.timing(fadeAnim, {
      toValue: 0.4,
      duration: 150,
      useNativeDriver: true,
    }).start();
    try {
      await initBibleDatabase(activeTranslationId);

      if (tag !== 'all' && isTagDataAvailable()) {
        // Tag-filtered selection using the curated mapping
        const hourKey = getCurrentHourKey();
        const ref = getRandomVerseRefForTag(tag as Exclude<VerseTagId, 'all'>, hourKey);
        if (ref) {
          const result = getVerseByReference(ref.bookName, ref.chapterNumber, ref.verseNumber);
          if (result) {
            setVerse(result.verse, result.bookName, result.chapterNumber);
            return;
          }
        }
        // Fallback: if tag lookup fails, use DB random
      }

      if (tag === 'all' && isTagDataAvailable()) {
        // For 'all' mode, also use seeded selection from curated pool
        const hourKey = getCurrentHourKey();
        const ref = getRandomVerseRefAll(hourKey);
        if (ref) {
          const result = getVerseByReference(ref.bookName, ref.chapterNumber, ref.verseNumber);
          if (result) {
            setVerse(result.verse, result.bookName, result.chapterNumber);
            return;
          }
        }
      }

      // Final fallback: use the original random DB selection
      const result = getRandomVerse();
      setVerse(result.verse, result.bookName, result.chapterNumber);
    } catch (err) {
      console.error('Failed to load verse:', err);
    } finally {
      // Fade back in after content updates
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  };

  // Refresh verse when app comes back to foreground
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && needsRefresh()) {
        refreshVerse(activeTag);
      }
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTag, needsRefresh]);

  // Load verse on mount or when it needs refreshing (hourly/daily depending on mode)
  useEffect(() => {
    if (!verse || needsRefresh()) {
      refreshVerse(activeTag);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh verse when the Bible translation changes
  useEffect(() => {
    refreshVerse(activeTag);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTranslationId]);

  const handleTagSelect = (tag: VerseTagId) => {
    const validatedTag = validateTagId(tag);
    setActiveTag(validatedTag);
    refreshVerse(validatedTag);
  };

  const handlePress = () => {
    if (verse && bookName) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.push(
        `/reader/${encodeURIComponent(bookName)}/${chapterNumber}?scrollTo=${verse.verseNumber}` as Href
      );
    }
  };

  const rotationLabel = rotationMode === 'hourly' ? 'Verse of the Hour' : 'Verse of the Day';

  return (
    <View>
      <TagSelector activeTag={activeTag} onTagSelect={handleTagSelect} />
      <Pressable onPress={handlePress} className="active:opacity-90">
        <GlassSurface variant="panel" className="p-6">
          <Text className="text-xs text-text-secondary font-sans font-semibold uppercase tracking-[1px] mb-2">
            {rotationLabel}
          </Text>
          <Animated.View style={{ opacity: fadeAnim }}>
            {!verse ? (
              <Text className="text-base text-text-secondary font-sans">Loading...
              </Text>
            ) : (
              <>
                <Text className="text-lg text-text-primary font-serif leading-[1.7]">
                  {verse.text}
                </Text>
                <View className="flex-row items-center justify-between mt-2">
                  <Text className="text-sm text-text-secondary font-sans font-medium">
                    — {bookName} {chapterNumber}:{verse.verseNumber}
                  </Text>
                  <Text className="text-xs text-text-secondary font-sans opacity-60">
                    Read in context →
                  </Text>
                </View>
              </>
            )}
          </Animated.View>
        </GlassSurface>
      </Pressable>
    </View>
  );
}
