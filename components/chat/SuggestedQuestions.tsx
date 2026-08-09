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
