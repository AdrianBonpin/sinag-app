import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/src/stores/settingsStore';
import type { BibleVerse } from '@/src/types/bible';

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

export interface VerseLongPressData {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
}

interface ContinuousVerseTextProps {
  verses: BibleVerse[];
  highlightedVerseNumber?: number;
  bookName?: string;
  chapterNumber?: number;
  onVerseLongPress?: (data: VerseLongPressData) => void;
  onParagraphLayout?: (verses: BibleVerse[], y: number) => void;
}

export default function ContinuousVerseText({
  verses,
  highlightedVerseNumber,
  bookName = '',
  chapterNumber = 0,
  onVerseLongPress,
  onParagraphLayout,
}: ContinuousVerseTextProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const reader = useSettingsStore((s) => s.reader);
  const fontFamily = reader.fontFamily === 'Ovo' ? 'Ovo' : 'Cabin';

  const [highlightedVerse, setHighlightedVerse] = useState<number | undefined>(
    highlightedVerseNumber != null && highlightedVerseNumber > 0
      ? highlightedVerseNumber
      : undefined
  );

  const highlightAnim = useRef(new Animated.Value(0)).current;
  const hasTriggeredHaptic = useRef(false);

  useEffect(() => {
    if (highlightedVerseNumber != null && highlightedVerseNumber > 0) {
      setHighlightedVerse(highlightedVerseNumber);
      hasTriggeredHaptic.current = false;

      // Animate highlight in smoothly
      Animated.timing(highlightAnim, {
        toValue: 1,
        duration: 350,
        useNativeDriver: false,
      }).start(() => {
        if (!hasTriggeredHaptic.current) {
          hasTriggeredHaptic.current = true;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
        }
      });

      // Fade out after delay
      const fadeTimer = setTimeout(() => {
        Animated.timing(highlightAnim, {
          toValue: 0,
          duration: 900,
          useNativeDriver: false,
        }).start(() => {
          setHighlightedVerse(undefined);
        });
      }, 2800);

      return () => clearTimeout(fadeTimer);
    }
  }, [highlightedVerseNumber]);

  const highlightColor = isDark
    ? 'rgba(255, 222, 99, 0.18)'
    : 'rgba(255, 222, 99, 0.35)';
  const glowColor = isDark
    ? 'rgba(255, 222, 99, 0.25)'
    : 'rgba(138, 112, 0, 0.15)';
  const verseNumberColor = isDark
    ? 'rgba(168, 162, 142, 0.6)'
    : 'rgba(107, 101, 72, 0.6)';
  const accentVerseNumberColor = isDark ? '#FFDE63' : '#8A7000';

  const paragraphs = useMemo(() => chunkArray(verses, 4), [verses]);

  const baseTextStyle = {
    fontSize: reader.fontSize,
    lineHeight: reader.fontSize * reader.lineHeight,
    fontFamily,
  };

  const verseNumberStyle = {
    fontSize: reader.fontSize * 0.55,
    lineHeight: reader.fontSize * reader.lineHeight,
    fontFamily: 'Cabin' as const,
    fontWeight: '600' as const,
    color: verseNumberColor,
  };

  const accentVerseNumberStyle = {
    ...verseNumberStyle,
    color: accentVerseNumberColor,
  };

  const handleLongPress = (verse: BibleVerse) => {
    if (onVerseLongPress) {
      onVerseLongPress({
        verse,
        bookName,
        chapterNumber,
      });
    }
  };

  return (
    <View>
      {paragraphs.map((paragraph, pIndex) => {
        const globalOffset = pIndex * 4;
        return (
          <View
            key={`p-${pIndex}`}
            onLayout={(event) => {
              const { y } = event.nativeEvent.layout;
              onParagraphLayout?.(paragraph, y);
            }}
            style={{
              marginBottom:
                pIndex < paragraphs.length - 1
                  ? reader.fontSize * reader.lineHeight * 0.75
                  : 0,
            }}
          >
            <Animated.Text style={baseTextStyle} className="text-text-primary">
              {paragraph.map((verse, vIndex) => {
                const isHighlighted = highlightedVerse === verse.verseNumber;
                const globalIndex = globalOffset + vIndex;
                const isLastOverall = globalIndex === verses.length - 1;

                return (
                  <Animated.Text
                    key={verse.id}
                    onLongPress={() => handleLongPress(verse)}
                    style={
                      isHighlighted
                        ? {
                            backgroundColor: highlightAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: ['transparent', highlightColor],
                            }),
                            textShadowColor: glowColor,
                            textShadowOffset: { width: 0, height: 0 },
                            textShadowRadius: 8,
                            borderRadius: 3,
                          }
                        : undefined
                    }
                  >
                    {vIndex > 0 && ' '}
                    <Text
                      style={
                        isHighlighted
                          ? accentVerseNumberStyle
                          : verseNumberStyle
                      }
                    >
                      {verse.verseNumber}
                    </Text>
                    {' '}
                    {verse.text}
                    {!isLastOverall && ' '}
                  </Animated.Text>
                );
              })}
            </Animated.Text>
          </View>
        );
      })}
    </View>
  );
}
