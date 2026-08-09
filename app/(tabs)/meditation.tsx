import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';

import BreathingCircle, { BREATHING_PATTERNS, type BreathingPhase } from '@/components/meditation/BreathingCircle';
import { GlassSurface } from '@/components/glass-surface';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTranslationStore } from '@/src/stores/translationStore';
import { useMeditationStore } from '@/src/stores/meditationStore';
import { useBookmarksStore } from '@/src/stores/bookmarksStore';
import { getVerseByReference, getRandomVerse, initBibleDatabase } from '@/src/services/bibleDatabase';
import {
  loadVerseTags,
  getCurrentHourKey,
  getRandomVerseRefForTag,
  getRandomVerseRefAll,
  isTagDataAvailable,
} from '@/src/services/verseTagService';
import { VERSE_TAGS, type VerseTagId } from '@/src/types/verseTag';
import { generateId } from '@/src/utils/uuid';
import type { BibleVerse } from '@/src/types/bible';

function pickVerseForTag(tag: VerseTagId): {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
} | null {
  try {
    if (tag !== 'all' && isTagDataAvailable()) {
      const hourKey = getCurrentHourKey();
      const ref = getRandomVerseRefForTag(tag as Exclude<VerseTagId, 'all'>, hourKey);
      if (ref) {
        const result = getVerseByReference(ref.bookName, ref.chapterNumber, ref.verseNumber);
        if (result && result.verse.text.length >= 15) {
          return result;
        }
      }
    }
    if (tag === 'all' && isTagDataAvailable()) {
      const hourKey = getCurrentHourKey();
      const ref = getRandomVerseRefAll(hourKey);
      if (ref) {
        const result = getVerseByReference(ref.bookName, ref.chapterNumber, ref.verseNumber);
        if (result && result.verse.text.length >= 15) {
          return result;
        }
      }
    }
    // Fallback
    const result = getRandomVerse();
    return result.verse.text.length >= 15 ? result : null;
  } catch {
    return null;
  }
}

export default function MeditationScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();
  useKeepAwake();

  const activeTranslationId = useTranslationStore((s) => s.activeId);
  const meditationSettings = useMeditationStore((s) => s.settings);
  const setLastUsedTag = useMeditationStore((s) => s.setLastUsedTag);
  const addSession = useMeditationStore((s) => s.addSession);

  const [isStarted, setIsStarted] = useState(false);
  const [currentVerse, setCurrentVerse] = useState<{
    verse: BibleVerse;
    bookName: string;
    chapterNumber: number;
  } | null>(null);
  const [currentPhase, setCurrentPhase] = useState<BreathingPhase>('inhale');
  const [cyclesCompleted, setCyclesCompleted] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [selectedTag, setSelectedTag] = useState<VerseTagId>(meditationSettings.lastUsedTag);
  const [isPaused, setIsPaused] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const verseCycleRef = useRef(0);
  const activeTimeRef = useRef(0);
  const appStateRef = useRef(AppState.currentState);

  // Load initial verse when screen focuses
  useFocusEffect(
    useCallback(() => {
      initBibleDatabase(activeTranslationId).then(() => {
        const result = pickVerseForTag(selectedTag);
        if (result) setCurrentVerse(result);
      });
    }, [activeTranslationId, selectedTag])
  );

  // Timer management
  useEffect(() => {
    if (!isStarted || isPaused) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      activeTimeRef.current += 1;
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isStarted, isPaused]);

  // Pause on background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (appStateRef.current === 'active' && nextState.match(/inactive|background/)) {
        setIsPaused(true);
      }
      appStateRef.current = nextState;
    });
    return () => sub.remove();
  }, []);

  const handleCycleComplete = useCallback(() => {
    setCyclesCompleted((prev) => {
      const newCount = prev + 1;
      verseCycleRef.current = newCount;

      // Change verse every 2 cycles
      if (newCount % 2 === 0) {
        const result = pickVerseForTag(selectedTag);
        if (result) setCurrentVerse(result);
      }
      return newCount;
    });
  }, [selectedTag]);

  const handlePhaseChange = useCallback((phase: BreathingPhase) => {
    setCurrentPhase(phase);
  }, []);

  const handleStart = () => {
    setIsStarted(true);
    setIsPaused(false);
    setElapsedSeconds(0);
    setCyclesCompleted(0);
    activeTimeRef.current = 0;
    verseCycleRef.current = 0;
    setLastUsedTag(selectedTag);
  };

  const handlePauseResume = () => {
    setIsPaused((prev) => !prev);
  };

  const handleEnd = () => {
    // Save session
    const session = {
      date: new Date().toISOString(),
      durationSeconds: elapsedSeconds,
      tag: selectedTag,
      verseRefs: currentVerse
        ? [`${currentVerse.bookName} ${currentVerse.chapterNumber}:${currentVerse.verse.verseNumber}`]
        : [],
    };
    addSession(session);

    setIsStarted(false);
    setIsPaused(false);
    setElapsedSeconds(0);
    setCyclesCompleted(0);
  };

  const handleSaveVerse = () => {
    if (!currentVerse) return;
    const { addBookmark } = useBookmarksStore.getState();
    addBookmark({
      id: generateId(),
      verseId: currentVerse.verse.id,
      bookId: currentVerse.verse.bookId,
      bookName: currentVerse.bookName,
      chapterNumber: currentVerse.chapterNumber,
      verseNumber: currentVerse.verse.verseNumber,
      text: currentVerse.verse.text,
      reference: `${currentVerse.bookName} ${currentVerse.chapterNumber}:${currentVerse.verse.verseNumber}`,
      createdAt: new Date().toISOString(),
    });
  };

  const pattern = BREATHING_PATTERNS[meditationSettings.breathingPattern] ?? BREATHING_PATTERNS['4-7-8'];

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const phaseLabels: Record<BreathingPhase, string> = {
    inhale: 'Breathe In',
    hold: 'Hold',
    exhale: 'Breathe Out',
    rest: 'Rest',
  };

  const phaseColors: Record<BreathingPhase, string> = {
    inhale: isDark ? '#BAF082' : '#6A9E2E',
    hold: isDark ? '#D4A017' : '#FFDE63',
    exhale: isDark ? '#5B8DEF' : '#3B82F6',
    rest: isDark ? '#A8A28E' : '#6B6548',
  };

  const iconColor = isDark ? '#F6F4E9' : '#171409';

  return (
    <View
      className="flex-1 bg-bg"
      style={{ paddingTop: insets.top }}
    >
      {/* Header */}
      <View className="px-6 pt-4 pb-2 flex-row items-center gap-3">
        <Pressable onPress={() => {
          if (isStarted) {
            handleEnd();
          }
          router.back();
        }} className="active:opacity-80 p-1">
          <Ionicons name={isStarted ? 'stop' : 'arrow-back'} size={24} color={iconColor} />
        </Pressable>
        <Text className="text-2xl text-text-primary font-serif">Meditate</Text>
        {isStarted && (
          <Text className="ml-auto text-lg text-text-secondary font-sans font-mono">
            {formatTime(elapsedSeconds)}
          </Text>
        )}
      </View>

      {!isStarted ? (
        /* ── Setup Screen ── */
        <View className="flex-1 px-6 items-center justify-center" style={{ gap: 24 }}>
          <Text className="text-3xl text-text-primary font-serif text-center">
            Begin Your Meditation
          </Text>
          <Text className="text-base text-text-secondary font-sans text-center">
            Choose a theme, then breathe along with the circle.
          </Text>

          {/* Theme selector */}
          <View className="flex-row flex-wrap justify-center" style={{ gap: 8 }}>
            {VERSE_TAGS.map((tag) => (
              <Pressable
                key={tag.id}
                onPress={() => setSelectedTag(tag.id)}
                className="px-4 py-2 rounded-full active:opacity-80"
                style={{
                  backgroundColor:
                    selectedTag === tag.id
                      ? isDark ? '#D4A017' : '#FFDE63'
                      : isDark ? '#1A1A14' : '#FFFFFF',
                  borderWidth: 1,
                  borderColor:
                    selectedTag === tag.id
                      ? isDark ? '#D4A017' : '#FFDE63'
                      : isDark ? '#2A2A22' : '#E8E6D8',
                }}
              >
                <Text
                  className="text-sm font-sans"
                  style={{
                    color: selectedTag === tag.id
                      ? isDark ? '#0F0F0B' : '#171409'
                      : isDark ? '#A8A28E' : '#6B6548',
                    fontWeight: selectedTag === tag.id ? '600' : '400',
                  }}
                >
                  {tag.emoji} {tag.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Breathing pattern selector */}
          <View className="flex-row" style={{ gap: 12 }}>
            {(['4-7-8', 'box'] as const).map((key) => (
              <Pressable
                key={key}
                onPress={() => useMeditationStore.getState().setBreathingPattern(key === '4-7-8' ? '4-7-8' : 'box')}
                className="px-5 py-3 rounded-xl active:opacity-80"
                style={{
                  backgroundColor:
                    meditationSettings.breathingPattern === key
                      ? isDark ? '#1A1A14' : '#FFFFFF'
                      : 'transparent',
                  borderWidth: 1,
                  borderColor:
                    meditationSettings.breathingPattern === key
                      ? isDark ? '#D4A017' : '#FFDE63'
                      : isDark ? '#2A2A22' : '#E8E6D8',
                }}
              >
                <Text
                  className="text-sm font-sans"
                  style={{
                    color:
                      meditationSettings.breathingPattern === key
                        ? isDark ? '#F6F4E9' : '#171409'
                        : isDark ? '#A8A28E' : '#6B6548',
                  }}
                >
                  {key === '4-7-8' ? '4-7-8 Relaxing' : 'Box Breathing'}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Start button */}
          <Pressable
            onPress={handleStart}
            className="px-10 py-4 rounded-full active:opacity-90"
            style={{ backgroundColor: isDark ? '#D4A017' : '#FFDE63' }}
          >
            <Text
              className="text-lg font-sans font-semibold"
              style={{ color: isDark ? '#0F0F0B' : '#171409' }}
            >
              Begin
            </Text>
          </Pressable>
        </View>
      ) : (
        /* ── Active Session ── */
        <View className="flex-1 items-center justify-center px-6" style={{ gap: 32 }}>
          {/* Phase label */}
          <View className="items-center">
            <Text
              className="text-2xl font-sans font-semibold"
              style={{ color: phaseColors[currentPhase] }}
            >
              {phaseLabels[currentPhase]}
            </Text>
            <Text className="text-sm text-text-secondary font-sans mt-1">
              Cycle {cyclesCompleted + 1}
            </Text>
          </View>

          {/* Breathing circle */}
          <BreathingCircle
            pattern={pattern}
            isActive={isStarted && !isPaused}
            onPhaseChange={handlePhaseChange}
            onCycleComplete={handleCycleComplete}
          />

          {/* Verse display */}
          {currentVerse && (
            <GlassSurface variant="panel" className="p-6 mx-4">
              <Text className="text-lg text-text-primary font-serif leading-[1.7] text-center">
                {currentVerse.verse.text}
              </Text>
              <Text className="text-sm text-text-secondary font-sans mt-2 text-center">
                — {currentVerse.bookName} {currentVerse.chapterNumber}:{currentVerse.verse.verseNumber}
              </Text>
            </GlassSurface>
          )}

          {/* Controls */}
          <View className="flex-row items-center" style={{ gap: 24 }}>
            <Pressable
              onPress={handlePauseResume}
              className="p-4 rounded-full active:opacity-80"
              style={{ backgroundColor: isDark ? '#1A1A14' : '#FFFFFF', borderWidth: 1, borderColor: isDark ? '#2A2A22' : '#E8E6D8' }}
            >
              <Ionicons
                name={isPaused ? 'play' : 'pause'}
                size={28}
                color={iconColor}
              />
            </Pressable>

            <Pressable
              onPress={handleEnd}
              className="p-4 rounded-full active:opacity-80"
              style={{ backgroundColor: isDark ? '#1A1A14' : '#FFFFFF', borderWidth: 1, borderColor: isDark ? '#2A2A22' : '#E8E6D8' }}
            >
              <Ionicons name="stop" size={28} color="#E53E3E" />
            </Pressable>

            {currentVerse && (
              <Pressable
                onPress={handleSaveVerse}
                className="p-4 rounded-full active:opacity-80"
                style={{ backgroundColor: isDark ? '#1A1A14' : '#FFFFFF', borderWidth: 1, borderColor: isDark ? '#2A2A22' : '#E8E6D8' }}
              >
                <Ionicons name="bookmark-outline" size={28} color={iconColor} />
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}
