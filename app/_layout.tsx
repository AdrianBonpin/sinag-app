import './global.css';
import { ThemeProvider, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/src/stores/settingsStore';
import { useOnboardingStore } from '@/src/stores/onboardingStore';
import { useBookmarksStore } from '@/src/stores/bookmarksStore';
import { useStreakStore } from '@/src/stores/streakStore';
import { useVerseStore } from '@/src/stores/verseStore';
import { useMeditationStore } from '@/src/stores/meditationStore';
import { useTranslationStore } from '@/src/stores/translationStore';
import { initBibleDatabase } from '@/src/services/bibleDatabase';
import { loadVerseTags } from '@/src/services/verseTagService';
import { checkOnDeviceAvailability } from '@/src/services/ai/aiKit';
import { Colors } from '@/constants/theme';
import { ToastProvider } from '@/components/ui/Toast';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const theme = useSettingsStore((state) => state.theme);

  const [loaded, error] = useFonts({
    Ovo: require('../assets/fonts/Ovo-Regular.ttf'),
    Cabin: require('../assets/fonts/Cabin-VariableFont_wdth,wght.ttf'),
    'Cabin-Italic': require('../assets/fonts/Cabin-Italic-VariableFont_wdth,wght.ttf'),
  });

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  useEffect(() => {
    useSettingsStore.getState().loadSettings();
    useOnboardingStore.getState().loadState();
    useBookmarksStore.getState().loadBookmarks();
    useStreakStore.getState().loadStreak();
    useVerseStore.getState().loadVerse();
    loadVerseTags();
    useTranslationStore.getState().migrateFromSettingsStore();
    useTranslationStore.getState().loadMetadata();
    useMeditationStore.getState().loadMeditation();
    // Check on-device AI availability (async, non-blocking)
    checkOnDeviceAvailability().then((available) => {
      console.log('[AI Kit] Available:', available);
    }).catch(() => {});

    // Initialize Bible DB after settings load so it's ready on HMR refresh
    const settings = useSettingsStore.getState();
    if (settings.translation) {
      initBibleDatabase(settings.translation).catch(console.error);
    }
  }, []);

  useEffect(() => {
    if (theme === 'dark') {
      Appearance.setColorScheme('dark');
    } else if (theme === 'light') {
      Appearance.setColorScheme('light');
    } else if (theme === 'system') {
      Appearance.setColorScheme(null);
    } else if (theme === 'sepia') {
      Appearance.setColorScheme('light');
    }
  }, [theme]);

  if (!loaded && !error) return null;

  const themeColors = Colors[colorScheme] ?? Colors.light;
  const baseNavTheme = colorScheme === 'dark' ? DarkTheme : DefaultTheme;

  const navigationTheme = {
    ...baseNavTheme,
    dark: colorScheme === 'dark',
    colors: {
      ...baseNavTheme.colors,
      primary: themeColors.tint,
      background: themeColors.background,
      card: themeColors.surface,
      text: themeColors.textPrimary,
      border: themeColors.border,
      notification: themeColors.accent,
    },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ToastProvider>
        <BottomSheetModalProvider>
          <ThemeProvider value={navigationTheme}>
        <Stack initialRouteName="index">
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="reader/[book]/[chapter]" options={{ headerShown: false }} />
          <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
          <Stack.Screen name="search" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ headerShown: false }} />
          <Stack.Screen name="chat" options={{ headerShown: false }} />
        </Stack>
        <StatusBar style="auto" />
          </ThemeProvider>
        </BottomSheetModalProvider>
      </ToastProvider>
    </GestureHandlerRootView>
  );
}
