import { Ionicons } from '@expo/vector-icons';
import { Text, View, useColorScheme } from 'react-native';

interface WelcomeCardProps {
  contextMessage?: string;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function WelcomeCard({ contextMessage }: WelcomeCardProps) {
  const greeting = getTimeGreeting();
  const scheme = useColorScheme() ?? 'light';
  const isDark = scheme === 'dark';

  // Muted warm tone for greeting — elegant and readable
  const greetingColor = isDark ? '#A8A28E' : '#8B7D5B';

  return (
    <View className="px-6 pt-16 pb-8">
      {/* Time greeting */}
      <Text
        className="text-[22px] leading-[1.3] font-serif"
        style={{ color: greetingColor }}
      >
        {greeting}
      </Text>

      {/* Decorative ornament */}
      <View className="my-4 items-center">
        <View
          className="w-10 h-10 rounded-full items-center justify-center"
          style={{
            backgroundColor: isDark ? 'rgba(212,160,23,0.08)' : 'rgba(139,125,91,0.06)',
          }}
        >
          <Ionicons
            name="book-outline"
            size={20}
            color={isDark ? '#A8A28E' : '#8B7D5B'}
          />
        </View>
      </View>

      {/* Main headline */}
      <Text
        className="text-[34px] text-text-primary font-serif leading-[1.3] mt-2 text-center"
        style={{ letterSpacing: -0.3 }}
      >
        How can I help you explore Scripture today
      </Text>

      {/* Subtitle */}
      <Text className="text-[15px] text-text-secondary font-sans leading-[1.5] mt-5 mb-2 text-center max-w-[300px] mx-auto">
        Ask anything — verses, meaning, context, or how it applies to your life.
      </Text>

      {/* Context message */}
      {contextMessage && (
        <View
          className="mt-6 px-4 py-2.5 rounded-xl self-center"
          style={{
            backgroundColor: isDark ? 'rgba(212,160,23,0.08)' : 'rgba(139,125,91,0.08)',
          }}
        >
          <Text className="text-sm text-text-secondary font-sans">
            {contextMessage}
          </Text>
        </View>
      )}
    </View>
  );
}
