/**
 * Centralized Data Clear Service
 *
 * Wipes all app data: Zustand stores, filesystem artifacts (AI models,
 * Bible databases), and MMKV storage. After clearing, navigates the
 * user to the onboarding screen.
 */

import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import { DEFAULT_SETTINGS } from '@/src/types/settings';
import { useSettingsStore } from '@/src/stores/settingsStore';
import { useOnboardingStore } from '@/src/stores/onboardingStore';
import { useBookmarksStore } from '@/src/stores/bookmarksStore';
import { useStreakStore } from '@/src/stores/streakStore';
import { useChatStore } from '@/src/stores/chatStore';
import { useVerseStore } from '@/src/stores/verseStore';
import { useTranslationStore } from '@/src/stores/translationStore';
import { useMeditationStore } from '@/src/stores/meditationStore';
import { storageUtils } from '@/src/services/storage';
import { closeBibleDatabase, deleteAllBibleDatabases } from '@/src/services/bibleDatabase';

/** Directory where on-device AI models are stored. */
const AI_MODELS_DIR = `${FileSystem.documentDirectory}ai-models`;

/**
 * Clear all application data and navigate to onboarding.
 *
 * Steps:
 * 1. Reset all Zustand stores to their default state
 * 2. Delete filesystem artifacts (AI models dir, Bible DBs)
 * 3. Nuclear-wipe MMKV storage
 * 4. Navigate to /onboarding
 */
export async function clearAllAppData(): Promise<void> {
  // 1. Reset all Zustand stores
  useSettingsStore.setState(DEFAULT_SETTINGS);
  useOnboardingStore.setState({ completed: false, selectedTranslation: 'WEB', aiEnabled: false });
  useBookmarksStore.setState({ bookmarks: [], collections: [] });
  useStreakStore.setState({ currentStreak: 0, longestStreak: 0, lastReadDate: '', lastReadPosition: null, history: {} });
  useChatStore.setState({ messages: [], isLoading: false, error: null, conversationId: '' });
  useVerseStore.setState({ verse: null, bookName: '', chapterNumber: 0, hourKey: '', activeTag: 'all' });
  useTranslationStore.setState({ translations: [], states: {}, activeId: 'WEB', metadataLoaded: false });
  useMeditationStore.setState({ sessions: [], settings: { lastUsedTag: 'comfort', breathingPattern: '4-7-8' } });

  // 2a. Close open Bible database before deleting files
  closeBibleDatabase();

  // 2b. Delete AI models directory (idempotent)
  try {
    await FileSystem.deleteAsync(AI_MODELS_DIR, { idempotent: true });
  } catch {
    // Best effort — directory may not exist
  }

  // 2c. Delete all Bible database files
  await deleteAllBibleDatabases();

  // 3. Nuclear-wipe MMKV — clears all persisted key/value pairs
  storageUtils.clear();

  // 4. Navigate to onboarding
  router.replace('/onboarding' as any);
}